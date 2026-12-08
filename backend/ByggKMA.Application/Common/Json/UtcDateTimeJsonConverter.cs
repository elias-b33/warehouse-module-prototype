using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace ByggKMA.Application.Common.Json;

/// <summary>
/// All timestamps in the API are UTC. SQLite does not store a DateTimeKind, so values read
/// back from the database come out as <see cref="DateTimeKind.Unspecified"/> and would be
/// written without a "Z"; browsers then read them as local time and shift them by the
/// user's offset. This converter always writes UTC with a trailing "Z", and reads incoming
/// values without an offset as UTC.
/// Registered for <see cref="DateTime"/>; System.Text.Json uses it for <c>DateTime?</c> too.
/// </summary>
public sealed class UtcDateTimeJsonConverter : JsonConverter<DateTime>
{
    public override DateTime Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var text = reader.GetString();
        if (!string.IsNullOrWhiteSpace(text)
            && DateTimeOffset.TryParse(
                text,
                CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal,
                out var parsed))
        {
            return parsed.UtcDateTime;
        }

        throw new JsonException($"'{text}' är inte ett giltigt datum.");
    }

    public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options)
    {
        var utc = value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc),
        };
        writer.WriteStringValue(utc);
    }
}
