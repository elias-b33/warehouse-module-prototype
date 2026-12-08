namespace ByggKMA.Application.Common.Exceptions;

public class NotFoundException : Exception
{
    public NotFoundException(string message) : base(message)
    {
    }
}

public class BusinessRuleException : Exception
{
    public IDictionary<string, string[]>? Errors { get; }

    public BusinessRuleException(string message, IDictionary<string, string[]>? errors = null)
        : base(message)
    {
        Errors = errors;
    }
}

public class ConflictException : Exception
{
    public ConflictException(string message) : base(message)
    {
    }
}
