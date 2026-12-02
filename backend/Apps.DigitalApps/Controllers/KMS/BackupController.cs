using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using NewFramework_Api.Models.Dto;
using NewFramework_Api.Models.Options;
using Npgsql;
using System.Diagnostics;

namespace NewFramework_Api.Controllers.KMS
{
    [Route("api/KMS/[controller]")]
    [ApiController]
    public class BackupController : ControllerBase
    {
        private readonly IConfiguration _configuration;
        private readonly BackupOptions _backupOptions;

        public BackupController(IConfiguration configuration, IOptions<BackupOptions> backupOptions)
        {
            _configuration = configuration;
            _backupOptions = backupOptions.Value;
        }

        [HttpGet("DownloadDbBackup")]
        public async Task<IActionResult> DownloadDbBackup()
        {
            string? backupFilePath = null;

            try
            {
                var db = DatabaseConnectionSettingsDto.FromConfiguration(_configuration);
                if (db is null)
                {
                    return StatusCode(StatusCodes.Status500InternalServerError, new
                    {
                        message = "ConnectionStrings:DefaultConnection is not configured in appsettings."
                    });
                }

                var pgDumpPath = ResolvePgDumpPath();
                if (string.IsNullOrWhiteSpace(pgDumpPath) || !System.IO.File.Exists(pgDumpPath))
                {
                    return StatusCode(StatusCodes.Status500InternalServerError, new
                    {
                        message = "pg_dump was not found. Set Backup:PgDumpPath in appsettings.json."
                    });
                }

                var backupFolder = GetBackupFolder();
                Directory.CreateDirectory(backupFolder);

                var fileName = $"KMS_Backup_{DateTime.Now:yyyyMMdd_HHmmss}.sql";
                backupFilePath = Path.Combine(backupFolder, fileName);

                var arguments =
                    $"-h \"{db.Host}\" " +
                    $"-p {db.Port} " +
                    $"-U \"{db.Username}\" " +
                    $"-d \"{db.Database}\" " +
                    $"-F p " +
                    $"--no-owner --no-acl " +
                    $"-f \"{backupFilePath}\"";

                var startInfo = new ProcessStartInfo
                {
                    FileName = pgDumpPath,
                    Arguments = arguments,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true,
                    UseShellExecute = false,
                    CreateNoWindow = true
                };
                startInfo.Environment["PGPASSWORD"] = db.Password;

                using var process = new Process { StartInfo = startInfo };
                process.Start();

                var stdError = await process.StandardError.ReadToEndAsync();
                await process.WaitForExitAsync();

                if (process.ExitCode != 0 || !System.IO.File.Exists(backupFilePath))
                {
                    return StatusCode(StatusCodes.Status500InternalServerError, new
                    {
                        message = "Failed to create database backup.",
                        error = string.IsNullOrWhiteSpace(stdError) ? "pg_dump did not create a backup file." : stdError
                    });
                }

                var fileBytes = await System.IO.File.ReadAllBytesAsync(backupFilePath);

                return File(fileBytes, "application/sql", fileName);
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to create database backup.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
            finally
            {
                TryDeleteFile(backupFilePath);
            }
        }

        [HttpPost("RestoreDbBackup")]
        [RequestSizeLimit(512_000_000)]
        public async Task<IActionResult> RestoreDbBackup(IFormFile file)
        {
            string? restoreFilePath = null;

            try
            {
                if (file == null || file.Length == 0)
                {
                    return BadRequest(new { message = "Please upload a valid .sql backup file." });
                }

                var extension = Path.GetExtension(file.FileName)?.ToLowerInvariant();
                if (extension is not (".sql" or ".backup" or ".dump"))
                {
                    return BadRequest(new { message = "Only .sql / .backup / .dump files are supported." });
                }

                var db = DatabaseConnectionSettingsDto.FromConfiguration(_configuration);
                if (db is null)
                {
                    return StatusCode(StatusCodes.Status500InternalServerError, new
                    {
                        message = "ConnectionStrings:DefaultConnection is not configured in appsettings."
                    });
                }

                var psqlPath = ResolvePsqlPath();
                if (string.IsNullOrWhiteSpace(psqlPath) || !System.IO.File.Exists(psqlPath))
                {
                    return StatusCode(StatusCodes.Status500InternalServerError, new
                    {
                        message = "psql was not found. Set Backup:PsqlPath in appsettings.json."
                    });
                }

                var backupFolder = GetBackupFolder();
                Directory.CreateDirectory(backupFolder);

                var safeName = Path.GetFileNameWithoutExtension(file.FileName);
                restoreFilePath = Path.Combine(
                    backupFolder,
                    $"KMS_Restore_{DateTime.Now:yyyyMMdd_HHmmss}_{safeName}{extension}");

                await using (var stream = System.IO.File.Create(restoreFilePath))
                {
                    await file.CopyToAsync(stream);
                }

                NpgsqlConnection.ClearAllPools();

                var restoreError = await RestoreIntoExistingDatabaseAsync(psqlPath, db, restoreFilePath, extension);
                if (!string.IsNullOrWhiteSpace(restoreError))
                {
                    return StatusCode(StatusCodes.Status500InternalServerError, new
                    {
                        success = false,
                        message = "Restore failed. The existing database was left unchanged.",
                        error = restoreError
                    });
                }

                NpgsqlConnection.ClearAllPools();

                return Ok(new
                {
                    success = true,
                    message = "Database restored successfully. Please wait while the application reloads.",
                    fileName = file.FileName,
                    reloadRequired = true
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    success = false,
                    message = "Failed to restore database backup.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
            finally
            {
                TryDeleteFile(restoreFilePath);
            }
        }

        /// <summary>
        /// Replaces objects inside the existing database in one transaction.
        /// The database itself is never dropped. A failed restore rolls back to the previous contents.
        /// </summary>
        private static async Task<string?> RestoreIntoExistingDatabaseAsync(
            string psqlPath,
            DatabaseConnectionSettingsDto db,
            string restoreFilePath,
            string extension)
        {
            if (!await DatabaseExistsAsync(db))
            {
                return $"Database \"{db.Database}\" does not exist. This restore does not drop or create databases. " +
                       "A PostgreSQL superuser must create the empty database, then run restore again.";
            }

            if (extension is ".backup" or ".dump")
            {
                var pgRestore = Path.Combine(Path.GetDirectoryName(psqlPath) ?? string.Empty, "pg_restore.exe");
                if (!System.IO.File.Exists(pgRestore))
                {
                    return "pg_restore was not found next to psql. Upload a plain .sql backup instead.";
                }

                var arguments =
                    $"-h \"{db.Host}\" -p {db.Port} -U \"{db.Username}\" -d \"{db.Database}\" " +
                    "--single-transaction --exit-on-error --clean --if-exists --no-owner --no-privileges " +
                    $"\"{restoreFilePath}\"";
                var custom = await RunToolAsync(pgRestore, arguments, db.Password);
                return custom.ExitCode == 0 ? null : FirstText(custom.Error, custom.Output, "pg_restore failed.");
            }

            var filteredPath = restoreFilePath + ".apply.sql";
            string? driverPath = null;
            try
            {
                await WriteRestoreScriptAsync(restoreFilePath, filteredPath);
                driverPath = Path.Combine(Path.GetTempPath(), $"KMS_RestoreDriver_{Guid.NewGuid():N}.sql");
                var includePath = filteredPath.Replace('\\', '/').Replace("'", "''");
                var driver = $$"""
                    \set ON_ERROR_STOP on
                    SET lock_timeout = '30s';
                    SELECT pg_terminate_backend(pid)
                    FROM pg_stat_activity
                    WHERE datname = current_database()
                      AND pid <> pg_backend_pid();
                    BEGIN;
                    DO $drop$
                    DECLARE r record;
                    BEGIN
                      FOR r IN
                        SELECT nspname
                        FROM pg_namespace
                        WHERE nspname NOT IN ('pg_catalog', 'information_schema')
                          AND nspname NOT LIKE 'pg\_%'
                      LOOP
                        EXECUTE format('DROP SCHEMA %I CASCADE', r.nspname);
                      END LOOP;
                      EXECUTE 'CREATE SCHEMA public';
                    END
                    $drop$;
                    \i '{{includePath}}'
                    COMMIT;
                    """;
                await System.IO.File.WriteAllTextAsync(driverPath, driver.Replace("\r\n", "\n"));

                var arguments =
                    $"-h \"{db.Host}\" -p {db.Port} -U \"{db.Username}\" -d \"{db.Database}\" " +
                    $"-v ON_ERROR_STOP=1 -f \"{driverPath}\"";
                var result = await RunToolAsync(psqlPath, arguments, db.Password);
                if (result.ExitCode == 0)
                {
                    return null;
                }

                return "The restore was rolled back. " + FirstText(result.Error, result.Output, "psql failed.");
            }
            finally
            {
                TryDeleteFile(filteredPath);
                TryDeleteFile(driverPath);
            }
        }

        private static async Task WriteRestoreScriptAsync(string sourcePath, string targetPath)
        {
            await using var input = new FileStream(sourcePath, FileMode.Open, FileAccess.Read, FileShare.Read);
            using var reader = new StreamReader(input);
            await using var output = new FileStream(targetPath, FileMode.Create, FileAccess.Write, FileShare.None);
            await using var writer = new StreamWriter(output);
            var inCopy = false;
            string? line;
            while ((line = await reader.ReadLineAsync()) != null)
            {
                if (!inCopy && IsCopyStart(line))
                {
                    inCopy = true;
                }
                else if (inCopy && line.TrimEnd() == "\\.")
                {
                    inCopy = false;
                }
                else if (!inCopy && IsCreatePublicSchema(line))
                {
                    await writer.WriteLineAsync("CREATE SCHEMA IF NOT EXISTS public;");
                    continue;
                }

                await writer.WriteLineAsync(line);
            }
        }

        private static bool IsCopyStart(string line)
        {
            return line.StartsWith("COPY ", StringComparison.Ordinal);
        }

        private static bool IsCreatePublicSchema(string line)
        {
            var collapsed = string.Join(' ', line.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
            return collapsed.StartsWith("CREATE SCHEMA public", StringComparison.OrdinalIgnoreCase)
                || collapsed.StartsWith("CREATE SCHEMA IF NOT EXISTS public", StringComparison.OrdinalIgnoreCase);
        }

        private static async Task<bool> DatabaseExistsAsync(DatabaseConnectionSettingsDto db)
        {
            var builder = new NpgsqlConnectionStringBuilder
            {
                Host = db.Host,
                Port = db.Port,
                Database = db.Database,
                Username = db.Username,
                Password = db.Password,
                Timeout = 15
            };

            try
            {
                await using var connection = new NpgsqlConnection(builder.ConnectionString);
                await connection.OpenAsync();
                return true;
            }
            catch (PostgresException ex) when (ex.SqlState == "3D000")
            {
                return false;
            }
        }

        private readonly record struct ToolResult(int ExitCode, string Output, string Error);

        private static async Task<ToolResult> RunToolAsync(string fileName, string arguments, string password)
        {
            var startInfo = new ProcessStartInfo
            {
                FileName = fileName,
                Arguments = arguments,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false,
                CreateNoWindow = true
            };
            startInfo.Environment["PGPASSWORD"] = password;

            using var process = new Process { StartInfo = startInfo };
            process.Start();
            var outputTask = process.StandardOutput.ReadToEndAsync();
            var errorTask = process.StandardError.ReadToEndAsync();
            await process.WaitForExitAsync();
            return new ToolResult(process.ExitCode, await outputTask, await errorTask);
        }

        private static string FirstText(string? error, string? output, string fallback)
        {
            if (!string.IsNullOrWhiteSpace(error))
            {
                return error.Trim();
            }

            if (!string.IsNullOrWhiteSpace(output))
            {
                return output.Trim();
            }

            return fallback;
        }

        private string GetBackupFolder()
        {
            if (!string.IsNullOrWhiteSpace(_backupOptions.TempFolder))
            {
                return _backupOptions.TempFolder;
            }

            return Path.Combine(
                _configuration["DocumentStorage:RootPath"] ?? Path.GetTempPath(),
                "Backups");
        }

        private string ResolvePgDumpPath()
        {
            if (!string.IsNullOrWhiteSpace(_backupOptions.PgDumpPath) &&
                System.IO.File.Exists(_backupOptions.PgDumpPath))
            {
                return _backupOptions.PgDumpPath;
            }

            return ResolvePostgresTool("pg_dump.exe") ?? _backupOptions.PgDumpPath ?? string.Empty;
        }

        private string ResolvePsqlPath()
        {
            if (!string.IsNullOrWhiteSpace(_backupOptions.PsqlPath) &&
                System.IO.File.Exists(_backupOptions.PsqlPath))
            {
                return _backupOptions.PsqlPath;
            }

            var pgDumpPath = ResolvePgDumpPath();
            if (!string.IsNullOrWhiteSpace(pgDumpPath))
            {
                var sibling = Path.Combine(Path.GetDirectoryName(pgDumpPath) ?? string.Empty, "psql.exe");
                if (System.IO.File.Exists(sibling))
                {
                    return sibling;
                }
            }

            return ResolvePostgresTool("psql.exe") ?? _backupOptions.PsqlPath ?? string.Empty;
        }

        private static string? ResolvePostgresTool(string toolFileName)
        {
            var commonRoots = new[]
            {
                @"C:\Program Files\PostgreSQL\18\bin",
                @"C:\Program Files\PostgreSQL\17\bin",
                @"C:\Program Files\PostgreSQL\16\bin",
                @"C:\Program Files\PostgreSQL\15\bin",
                @"C:\Program Files\PostgreSQL\14\bin"
            };

            return commonRoots
                .Select(root => Path.Combine(root, toolFileName))
                .FirstOrDefault(System.IO.File.Exists);
        }

        private static void TryDeleteFile(string? path)
        {
            if (string.IsNullOrWhiteSpace(path) || !System.IO.File.Exists(path))
            {
                return;
            }

            try
            {
                System.IO.File.Delete(path);
            }
            catch
            {
                // ignore cleanup errors
            }
        }
    }
}
