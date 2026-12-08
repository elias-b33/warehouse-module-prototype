using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.DTOs;

public record AccessoryRuleDto(
    int Id,
    int SourceArticleId,
    string SourceArticleSku,
    string SourceArticleName,
    int RequiredArticleId,
    string RequiredArticleSku,
    string RequiredArticleName,
    AccessoryRuleType RuleType,
    decimal QuantityRatio,
    decimal MinQuantity,
    string Description,
    bool IsActive);

public record CreateAccessoryRuleRequest(
    int SourceArticleId,
    int RequiredArticleId,
    AccessoryRuleType RuleType,
    decimal QuantityRatio,
    decimal MinQuantity,
    string Description,
    bool? IsActive);
