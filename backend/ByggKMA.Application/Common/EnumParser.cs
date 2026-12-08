using System.Reflection;
using System.Text.Json.Serialization;
using ByggKMA.Application.Common.Exceptions;

namespace ByggKMA.Application.Common;

public static class EnumParser
{
    public static bool TryParseApiValue<TEnum>(string? value, out TEnum parsed)
        where TEnum : struct, Enum
    {
        parsed = default;
        if (string.IsNullOrWhiteSpace(value))
        {
            return false;
        }

        var trimmed = value.Trim();

        if (Enum.TryParse<TEnum>(trimmed, ignoreCase: true, out var directMatch))
        {
            parsed = directMatch;
            return true;
        }

        foreach (var field in typeof(TEnum).GetFields(BindingFlags.Public | BindingFlags.Static))
        {
            var attr = field.GetCustomAttribute<JsonStringEnumMemberNameAttribute>();
            if (attr is not null && string.Equals(attr.Name, trimmed, StringComparison.OrdinalIgnoreCase))
            {
                parsed = (TEnum)field.GetValue(null)!;
                return true;
            }
        }

        return false;
    }

    public static TEnum? ParseOptionalQueryEnum<TEnum>(string? rawValue, string parameterName)
        where TEnum : struct, Enum
    {
        if (string.IsNullOrWhiteSpace(rawValue))
        {
            return null;
        }

        if (TryParseApiValue<TEnum>(rawValue, out var parsed))
        {
            return parsed;
        }

        var allowed = string.Join(", ", GetAllApiValues<TEnum>());
        throw new BusinessRuleException(
            $"Ogiltigt värde '{rawValue}' för parametern '{parameterName}'. Tillåtna värden: {allowed}.");
    }

    public static string ToApiString<TEnum>(this TEnum enumValue)
        where TEnum : struct, Enum
    {
        var field = typeof(TEnum).GetField(enumValue.ToString());
        var attr = field?.GetCustomAttribute<JsonStringEnumMemberNameAttribute>();
        return attr?.Name ?? enumValue.ToString();
    }

    public static IReadOnlyList<string> GetAllApiValues<TEnum>()
        where TEnum : struct, Enum
    {
        return Enum.GetValues<TEnum>()
            .Select(v => v.ToApiString())
            .ToArray();
    }
}
