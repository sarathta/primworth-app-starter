using System.Text;
using GoRules.ZenEngine;

namespace Primworth_API.OrderManagement.Rolling;

public sealed class ZenRuleRunner : IDisposable
{
    private readonly ZenEngine _engine = new(loader: null, customNode: null);

    public async Task<string> EvaluateAsync(string graphJson, string inputJson, CancellationToken cancellationToken)
    {
        using var decision = _engine.CreateDecision(new JsonBuffer(Encoding.UTF8.GetBytes(graphJson)));
        var response = await decision.Evaluate(new JsonBuffer(Encoding.UTF8.GetBytes(inputJson)), null).WaitAsync(cancellationToken);
        return response.Result.ToString() ?? "";
    }

    public void Validate(string graphJson)
    {
        using var decision = _engine.CreateDecision(new JsonBuffer(Encoding.UTF8.GetBytes(graphJson)));
        decision.Validate();
    }

    public void Dispose() => _engine.Dispose();
}
