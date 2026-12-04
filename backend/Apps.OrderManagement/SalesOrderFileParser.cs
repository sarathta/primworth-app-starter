using System.Globalization;
using System.Text;
using ClosedXML.Excel;

namespace Primworth_API.OrderManagement;

public static class SalesOrderFileParser
{
    public static List<(SalesOrderRow? Row, string? FieldError)> Parse(string fileName, Stream content)
    {
        var extension = Path.GetExtension(fileName).ToLowerInvariant();
        var table = extension switch
        {
            ".csv" => ReadCsv(content),
            ".xlsx" => ReadXlsx(content),
            _ => throw new InvalidDataException("file"),
        };
        if (table.Count == 0) return new List<(SalesOrderRow?, string?)>();

        var headers = table[0].Select(h => h.Trim()).ToList();
        var rows = new List<(SalesOrderRow?, string?)>();
        for (var i = 1; i < table.Count; i++)
        {
            if (table[i].All(string.IsNullOrWhiteSpace)) continue;
            var cells = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            for (var c = 0; c < headers.Count && c < table[i].Count; c++)
            {
                if (!string.IsNullOrWhiteSpace(headers[c])) cells[SalesOrderRows.CanonicalHeader(headers[c])] = table[i][c];
            }
            var invalid = SalesOrderRows.InvalidField(cells);
            rows.Add((SalesOrderRows.FromCells(cells), invalid));
        }
        return rows;
    }

    private static List<List<string>> ReadCsv(Stream content)
    {
        using var reader = new StreamReader(content, Encoding.UTF8, detectEncodingFromByteOrderMarks: true, leaveOpen: true);
        var rows = new List<List<string>>();
        while (reader.ReadLine() is { } line)
        {
            if (rows.Count == 0) line = line.TrimStart('\uFEFF');
            if (string.IsNullOrWhiteSpace(line)) continue;
            rows.Add(SplitCsv(line));
        }
        return rows;
    }

    private static List<string> SplitCsv(string line)
    {
        var cells = new List<string>();
        var current = new StringBuilder();
        var quoted = false;
        for (var i = 0; i < line.Length; i++)
        {
            var ch = line[i];
            if (quoted)
            {
                if (ch == '"' && i + 1 < line.Length && line[i + 1] == '"') { current.Append('"'); i++; }
                else if (ch == '"') quoted = false;
                else current.Append(ch);
            }
            else if (ch == '"') quoted = true;
            else if (ch == ',') { cells.Add(current.ToString().Trim()); current.Clear(); }
            else current.Append(ch);
        }
        cells.Add(current.ToString().Trim());
        return cells;
    }

    private static List<List<string>> ReadXlsx(Stream content)
    {
        using var workbook = new XLWorkbook(content);
        var sheet = workbook.Worksheets.First();
        var lastRow = sheet.LastRowUsed()?.RowNumber() ?? 0;
        var lastColumn = sheet.LastColumnUsed()?.ColumnNumber() ?? 0;
        var rows = new List<List<string>>();
        if (lastRow == 0 || lastColumn == 0) return rows;
        for (var r = 1; r <= lastRow; r++)
        {
            var row = sheet.Row(r);
            var cells = new List<string>(lastColumn);
            for (var c = 1; c <= lastColumn; c++)
                cells.Add(CellText(row.Cell(c)));
            rows.Add(cells);
        }
        return rows;
    }

    private static string CellText(IXLCell cell)
    {
        if (cell.IsEmpty()) return "";
        return cell.DataType switch
        {
            XLDataType.Number => NumberText(cell.GetDouble()),
            XLDataType.DateTime => cell.GetDateTime().ToString("o", CultureInfo.InvariantCulture),
            XLDataType.Boolean => cell.GetBoolean() ? "true" : "false",
            _ => cell.GetString().Trim(),
        };
    }

    private static string NumberText(double number)
    {
        if (double.IsNaN(number) || double.IsInfinity(number)) return "";
        var rounded = Math.Round(number);
        if (Math.Abs(number) < 1e15 && Math.Abs(number - rounded) < 1e-9)
            return rounded.ToString("0", CultureInfo.InvariantCulture);
        return number.ToString("0.############################", CultureInfo.InvariantCulture);
    }
}
