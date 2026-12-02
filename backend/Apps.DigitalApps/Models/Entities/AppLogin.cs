using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class AppLogin
{
    public long Id { get; set; }

    public string EmpCode { get; set; } = null!;

    public string Email { get; set; } = null!;

    public string Password { get; set; } = null!;

    public string FirstName { get; set; } = null!;

    public string LastName { get; set; } = null!;

    public bool IsActive { get; set; }
}
