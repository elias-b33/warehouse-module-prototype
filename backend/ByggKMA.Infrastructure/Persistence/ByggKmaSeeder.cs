using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Infrastructure.Persistence;

public class ByggKmaSeeder
{
    private readonly ByggKmaDbContext _db;

    public ByggKmaSeeder(ByggKmaDbContext db)
    {
        _db = db;
    }

    public async Task SeedAsync(CancellationToken cancellationToken = default)
    {
        await _db.Database.EnsureCreatedAsync(cancellationToken);
        await UpgradeSchemaAsync(cancellationToken);

        // Idempotent guard
        if (await _db.Projects.AnyAsync(cancellationToken))
        {
            return;
        }

        var now = DateTime.UtcNow;

        // =====================================================================
        // 1. Projects (4 realistic Swedish construction projects)
        // =====================================================================
        var prjEkbacken = new Project
        {
            Code = "PRJ-2026-101",
            Name = "Kv. Ekbacken – Kontorsombyggnad Linköping",
            Customer = "Stångåstaden Fastigheter AB",
            SiteAddress = "Storgatan 42, 582 23 Linköping",
            EnvironmentType = EnvironmentType.Inomhus,
            KmaStatus = KmaStatus.Godkänd,
            KmaRequirements = "SundaHus A eller BASTA-godkända material. SDB krävs för all kemi, spackel och tätskikt.",
            BudgetSek = 680000m,
            Status = ProjectStatus.Aktiv
        };

        var prjMalmslatt = new Project
        {
            Code = "PRJ-2026-102",
            Name = "Malmslätt VA & Fjärrvärme Etapp 2",
            Customer = "Tekniska verken i Linköping AB",
            SiteAddress = "Malmslättsvägen 118, 586 65 Linköping",
            EnvironmentType = EnvironmentType.MarkAnlaggning,
            KmaStatus = KmaStatus.ÅtgärdKrävs,
            KmaRequirements = "Endast BASTA-godkända mark- och VA-material. Verifierat SDB och P3-andningsskydd obligatoriskt vid 2K epoxiarbete.",
            BudgetSek = 540000m,
            Status = ProjectStatus.Aktiv
        };

        var prjTornby = new Project
        {
            Code = "PRJ-2026-103",
            Name = "Tornby Hallbyggnad – Tak & Fasad",
            Customer = "Tornby Logistikfastigheter AB",
            SiteAddress = "Roxengatan 9, 582 73 Linköping",
            EnvironmentType = EnvironmentType.Utomhus,
            KmaStatus = KmaStatus.Pågår,
            KmaRequirements = "Utomhusklassade väderbeständiga material (rostfri A4 / NTR-AB). Fallskydd och PPE-kontroll före montage.",
            BudgetSek = 820000m,
            Status = ProjectStatus.Aktiv
        };

        var prjValla = new Project
        {
            Code = "PRJ-2026-104",
            Name = "Valla Förskola – Våtrum & Renovering",
            Customer = "Linköpings Kommun Fastigheter",
            SiteAddress = "Westmansgatan 28, 582 16 Linköping",
            EnvironmentType = EnvironmentType.Blandat,
            KmaStatus = KmaStatus.Godkänd,
            KmaRequirements = "SundaHus A/B för våtrumsmaterial. BASTA-registrerat tätskikt och godkända säkerhetsdatablad (SDB).",
            BudgetSek = 420000m,
            Status = ProjectStatus.Aktiv
        };

        _db.Projects.AddRange(prjEkbacken, prjMalmslatt, prjTornby, prjValla);
        await _db.SaveChangesAsync(cancellationToken);

        // =====================================================================
        // 2. KMA Check Items (3-4 per project)
        // =====================================================================
        var kmaChecks = new List<KmaCheckItem>
        {
            // PRJ-2026-101 (Ekbacken — all Godkänd)
            new() { ProjectId = prjEkbacken.Id, Category = KmaCategory.Kvalitet, Title = "Egenkontroll innerväggar och ljudklass R'w 48 dB", Status = KmaCheckStatus.Godkänd, Responsible = "Anna Bergström", UpdatedAt = now.AddDays(-6), LinkedSafetyDoc = "EK-PRJ101-VAGG.pdf" },
            new() { ProjectId = prjEkbacken.Id, Category = KmaCategory.Miljö, Title = "Loggbok BASTA/SundaHus för skivmaterial och spackel", Status = KmaCheckStatus.Godkänd, Responsible = "Sara Holm", UpdatedAt = now.AddDays(-5), LinkedSafetyDoc = "MILJO-PRJ101-LOGG.pdf" },
            new() { ProjectId = prjEkbacken.Id, Category = KmaCategory.Arbetsmiljö, Title = "Säkerhetsdatablad (SDB) och dammutsug vid gipshantering", Status = KmaCheckStatus.Godkänd, Responsible = "Anna Bergström", UpdatedAt = now.AddDays(-4), LinkedSafetyDoc = "SDB-PRJ101-AMP.pdf" },
            new() { ProjectId = prjEkbacken.Id, Category = KmaCategory.Arbetsmiljö, Title = "Ergonomisk skivlyft och logistikplan plan 2–3", Status = KmaCheckStatus.Godkänd, Responsible = "Marcus Ek", UpdatedAt = now.AddDays(-3), LinkedSafetyDoc = "AMP-PRJ101-LYFT.pdf" },

            // PRJ-2026-102 (Malmslätt VA — has ÅtgärdKrävs on SDB for Epoxibruk!)
            new() { ProjectId = prjMalmslatt.Id, Category = KmaCategory.Kvalitet, Title = "Täthetsprovning PEM-ledningar 32mm enligt AMA Anläggning", Status = KmaCheckStatus.Godkänd, Responsible = "Johan Lindqvist", UpdatedAt = now.AddDays(-5), LinkedSafetyDoc = "AMA-VA-PRJ102.pdf" },
            new() { ProjectId = prjMalmslatt.Id, Category = KmaCategory.Miljö, Title = "BASTA-kontroll för samtliga markrör och kopplingar", Status = KmaCheckStatus.Godkänd, Responsible = "Sara Holm", UpdatedAt = now.AddDays(-4), LinkedSafetyDoc = "BASTA-VA-2026.pdf" },
            new() { ProjectId = prjMalmslatt.Id, Category = KmaCategory.Arbetsmiljö, Title = "Schaktsäkerhet, varselkläder klass 3 och avspärrning", Status = KmaCheckStatus.Pågår, Responsible = "Johan Lindqvist", UpdatedAt = now.AddDays(-2), LinkedSafetyDoc = "AMP-SCHAKT-102.pdf" },
            new() { ProjectId = prjMalmslatt.Id, Category = KmaCategory.Arbetsmiljö, Title = "Godkänn säkerhetsdatablad (SDB-2026-EPX) och härdplastutbildning för 2K epoxibruk", Status = KmaCheckStatus.ÅtgärdKrävs, Responsible = "Sara Holm", UpdatedAt = now.AddDays(-1), LinkedSafetyDoc = "SDB-2026-EPX.pdf" },

            // PRJ-2026-103 (Tornby — Pågår)
            new() { ProjectId = prjTornby.Id, Category = KmaCategory.Kvalitet, Title = "Kontroll korrosivitetsklass C4 på fasad- och takfästdon", Status = KmaCheckStatus.Godkänd, Responsible = "Erik Lindholm", UpdatedAt = now.AddDays(-7), LinkedSafetyDoc = "KVAL-C4-103.pdf" },
            new() { ProjectId = prjTornby.Id, Category = KmaCategory.Miljö, Title = "Källsortering trä, plåt och emballage på etableringsyta", Status = KmaCheckStatus.Godkänd, Responsible = "Sara Holm", UpdatedAt = now.AddDays(-4), LinkedSafetyDoc = "AVFALL-PRJ103.pdf" },
            new() { ProjectId = prjTornby.Id, Category = KmaCategory.Arbetsmiljö, Title = "Fallskyddsplan, skyliftbesiktning och kranlyftsplan", Status = KmaCheckStatus.Pågår, Responsible = "Erik Lindholm", UpdatedAt = now.AddDays(-1), LinkedSafetyDoc = "AMP-FALL-103.pdf" },

            // PRJ-2026-104 (Valla Förskola — all Godkänd)
            new() { ProjectId = prjValla.Id, Category = KmaCategory.Kvalitet, Title = "BBV-behörighet och våtrumsintyg för tätskiktssystem", Status = KmaCheckStatus.Godkänd, Responsible = "Sara Holm", UpdatedAt = now.AddDays(-6), LinkedSafetyDoc = "BBV-PRJ104.pdf" },
            new() { ProjectId = prjValla.Id, Category = KmaCategory.Miljö, Title = "Giftfri förskola – SundaHus A/B kontroll på våtrumskemi", Status = KmaCheckStatus.Godkänd, Responsible = "Sara Holm", UpdatedAt = now.AddDays(-5), LinkedSafetyDoc = "SUNDAHUS-VALLA.pdf" },
            new() { ProjectId = prjValla.Id, Category = KmaCategory.Arbetsmiljö, Title = "Säkerhetsdatablad (SDB) för tätskiktsprimer och kemhandskar", Status = KmaCheckStatus.Godkänd, Responsible = "Anna Bergström", UpdatedAt = now.AddDays(-3), LinkedSafetyDoc = "SDB-2026-TAT.pdf" },
            new() { ProjectId = prjValla.Id, Category = KmaCategory.Arbetsmiljö, Title = "Dammavskiljning och barnfri byggzon mot förskolegård", Status = KmaCheckStatus.Godkänd, Responsible = "Anna Bergström", UpdatedAt = now.AddDays(-2), LinkedSafetyDoc = "AMP-VALLA-ZON.pdf" }
        };

        _db.KmaCheckItems.AddRange(kmaChecks);
        await _db.SaveChangesAsync(cancellationToken);

        // =====================================================================
        // 3. Articles (22 realistic Swedish construction & civil-engineering items)
        //    3 articles intentionally at/below MinStockLevel:
        //    SKR-GIPS-32 (avail 12 <= 15), FOG-REMSA-75 (avail 12 <= 15), PPE-MASK-P3 (avail 9 <= 10)
        // =====================================================================
        var gipsStd13 = new Article
        {
            Sku = "GIPS-STD-13", Name = "Gipsskiva Standard 13x900x2500mm", Category = "Skivmaterial",
            Unit = "st", UnitPriceSek = 119m, WeightKg = 20.5m,
            StockQuantity = 260m, ReservedQuantity = 20m, MinStockLevel = 60m,
            ShelfLocation = "A-01-01", EnvironmentClass = ArticleEnvironmentClass.Inomhus,
            DimensionMm = "13mm", EcoCertification = EcoCertification.BASTA
        };
        var gipsUte13 = new Article
        {
            Sku = "GIPS-UTE-13", Name = "Utomhusgips Vindskydd 13x1200x2500mm", Category = "Skivmaterial",
            Unit = "st", UnitPriceSek = 189m, WeightKg = 24.0m,
            StockQuantity = 140m, ReservedQuantity = 0m, MinStockLevel = 30m,
            ShelfLocation = "A-01-02", EnvironmentClass = ArticleEnvironmentClass.Utomhus,
            DimensionMm = "13mm", EcoCertification = EcoCertification.BASTA
        };
        var gipsVat13 = new Article
        {
            Sku = "GIPS-VAT-13", Name = "Våtrumsskiva Glasfiberarmerad 13x900x2400mm", Category = "Skivmaterial",
            Unit = "st", UnitPriceSek = 235m, WeightKg = 21.0m,
            StockQuantity = 95m, ReservedQuantity = 0m, MinStockLevel = 25m,
            ShelfLocation = "A-01-03", EnvironmentClass = ArticleEnvironmentClass.Alla,
            DimensionMm = "13mm", EcoCertification = EcoCertification.SundaHusA
        };
        var reg45x95 = new Article
        {
            Sku = "REG-45X95", Name = "Konstruktionsvirke C24 45x95mm (4,2m)", Category = "Reglar & Virke",
            Unit = "st", UnitPriceSek = 148m, WeightKg = 9.2m,
            StockQuantity = 180m, ReservedQuantity = 30m, MinStockLevel = 40m,
            ShelfLocation = "A-02-01", EnvironmentClass = ArticleEnvironmentClass.Alla,
            DimensionMm = "45x95mm", EcoCertification = EcoCertification.BASTA
        };
        var regStal70 = new Article
        {
            Sku = "REG-STAL-70", Name = "Stålregel SK 70mm (2,5m)", Category = "Reglar & Virke",
            Unit = "st", UnitPriceSek = 64m, WeightKg = 2.1m,
            StockQuantity = 310m, ReservedQuantity = 0m, MinStockLevel = 80m,
            ShelfLocation = "A-02-02", EnvironmentClass = ArticleEnvironmentClass.Inomhus,
            DimensionMm = "70mm", EcoCertification = EcoCertification.SundaHusA
        };
        var trallImp28 = new Article
        {
            Sku = "TRALL-IMP-28", Name = "Tryckimpregnerad Trall NTR/AB 28x120mm (4,2m)", Category = "Reglar & Virke",
            Unit = "st", UnitPriceSek = 112m, WeightKg = 7.8m,
            StockQuantity = 220m, ReservedQuantity = 0m, MinStockLevel = 50m,
            ShelfLocation = "UTE-01", EnvironmentClass = ArticleEnvironmentClass.Utomhus,
            DimensionMm = "28mm", EcoCertification = EcoCertification.BASTA
        };
        var skrGips32 = new Article
        {
            Sku = "SKR-GIPS-32", Name = "Gipsskruv 3,9x32mm Fosfaterad (1000-pack)", Category = "Fästelement",
            Unit = "fpk", UnitPriceSek = 165m, WeightKg = 1.8m,
            StockQuantity = 16m, ReservedQuantity = 4m, MinStockLevel = 15m,
            ShelfLocation = "B-01-01", EnvironmentClass = ArticleEnvironmentClass.Inomhus,
            DimensionMm = "32mm", EcoCertification = EcoCertification.BASTA
        };
        var skrUteA4 = new Article
        {
            Sku = "SKR-UTE-A4", Name = "Fasad- & Trallskruv Rostfri A4 4,8x55mm (250-pack)", Category = "Fästelement",
            Unit = "fpk", UnitPriceSek = 245m, WeightKg = 1.4m,
            StockQuantity = 48m, ReservedQuantity = 0m, MinStockLevel = 15m,
            ShelfLocation = "B-01-02", EnvironmentClass = ArticleEnvironmentClass.Utomhus,
            DimensionMm = "55mm", EcoCertification = EcoCertification.BASTA
        };
        var ankBult12 = new Article
        {
            Sku = "ANK-BULT-12", Name = "Expanderbult Varmförzinkad M12x110mm (25-pack)", Category = "Fästelement",
            Unit = "fpk", UnitPriceSek = 390m, WeightKg = 3.2m,
            StockQuantity = 28m, ReservedQuantity = 0m, MinStockLevel = 10m,
            ShelfLocation = "B-02-01", EnvironmentClass = ArticleEnvironmentClass.Alla,
            DimensionMm = "12mm", EcoCertification = EcoCertification.BASTA
        };
        var spackGips10 = new Article
        {
            Sku = "SPACK-GIPS-10", Name = "Handspackel Medium Fin 10L", Category = "Spackel & Tillbehör",
            Unit = "hink", UnitPriceSek = 275m, WeightKg = 14.5m,
            StockQuantity = 36m, ReservedQuantity = 3m, MinStockLevel = 10m,
            ShelfLocation = "B-03-01", EnvironmentClass = ArticleEnvironmentClass.Inomhus,
            DimensionMm = null, EcoCertification = EcoCertification.SundaHusA
        };
        var fogRemsa75 = new Article
        {
            Sku = "FOG-REMSA-75", Name = "Pappersremsa för Gipsskarv 50mmx75m", Category = "Spackel & Tillbehör",
            Unit = "rulle", UnitPriceSek = 89m, WeightKg = 0.4m,
            StockQuantity = 14m, ReservedQuantity = 2m, MinStockLevel = 15m,
            ShelfLocation = "B-03-02", EnvironmentClass = ArticleEnvironmentClass.Inomhus,
            DimensionMm = "50mm", EcoCertification = EcoCertification.BASTA
        };
        var pemSlang32 = new Article
        {
            Sku = "PEM-SLANG-32", Name = "PEM-slang 32mm PN10 Blårand (rulle 50m)", Category = "VA & Mark",
            Unit = "rulle", UnitPriceSek = 1390m, WeightKg = 16.5m,
            StockQuantity = 22m, ReservedQuantity = 0m, MinStockLevel = 5m,
            ShelfLocation = "UTE-02", EnvironmentClass = ArticleEnvironmentClass.Utomhus,
            DimensionMm = "32mm", EcoCertification = EcoCertification.BASTA
        };
        var prkKop32 = new Article
        {
            Sku = "PRK-KOP-32", Name = "PRK-koppling Rak 32mm Mässing", Category = "VA & Mark",
            Unit = "st", UnitPriceSek = 185m, WeightKg = 0.45m,
            StockQuantity = 65m, ReservedQuantity = 0m, MinStockLevel = 15m,
            ShelfLocation = "C-01-01", EnvironmentClass = ArticleEnvironmentClass.Alla,
            DimensionMm = "32mm", EcoCertification = EcoCertification.BASTA
        };
        var prkKop25 = new Article
        {
            Sku = "PRK-KOP-25", Name = "PRK-koppling Rak 25mm Mässing", Category = "VA & Mark",
            Unit = "st", UnitPriceSek = 145m, WeightKg = 0.32m,
            StockQuantity = 54m, ReservedQuantity = 0m, MinStockLevel = 15m,
            ShelfLocation = "C-01-02", EnvironmentClass = ArticleEnvironmentClass.Alla,
            DimensionMm = "25mm", EcoCertification = EcoCertification.BASTA
        };
        var stodhylsa32 = new Article
        {
            Sku = "STODHYLSA-32", Name = "Stödhylsa Rostfri 32mm för PEM-slang", Category = "VA & Mark",
            Unit = "st", UnitPriceSek = 34m, WeightKg = 0.08m,
            StockQuantity = 140m, ReservedQuantity = 0m, MinStockLevel = 30m,
            ShelfLocation = "C-01-03", EnvironmentClass = ArticleEnvironmentClass.Alla,
            DimensionMm = "32mm", EcoCertification = EcoCertification.BASTA
        };
        var markdukN2 = new Article
        {
            Sku = "MARKDUK-N2", Name = "Fiberduk / Geotextil Klass N2 (2x100m)", Category = "VA & Mark",
            Unit = "rulle", UnitPriceSek = 1890m, WeightKg = 24.0m,
            StockQuantity = 14m, ReservedQuantity = 0m, MinStockLevel = 4m,
            ShelfLocation = "UTE-03", EnvironmentClass = ArticleEnvironmentClass.Utomhus,
            DimensionMm = null, EcoCertification = EcoCertification.BASTA
        };
        var epoxiBruk5 = new Article
        {
            Sku = "EPOXI-BRUK-5", Name = "2K Epoxibruk Industrikvalitet 5kg", Category = "Tätskikt & Kemi",
            Unit = "fpk", UnitPriceSek = 895m, WeightKg = 5.4m,
            StockQuantity = 19m, ReservedQuantity = 0m, MinStockLevel = 6m,
            ShelfLocation = "KEMI-01", EnvironmentClass = ArticleEnvironmentClass.Alla,
            DimensionMm = null, EcoCertification = EcoCertification.BASTA,
            RequiresSafetyDataSheet = true, SafetyDataSheetCode = "SDB-2026-EPX",
            RequiresPpe = true, RecommendedPpeSku = "PPE-MASK-P3"
        };
        var tatFolie15 = new Article
        {
            Sku = "TAT-FOLIE-15", Name = "Tätskiktsfolie Våtrum 1x15m", Category = "Tätskikt & Kemi",
            Unit = "rulle", UnitPriceSek = 1650m, WeightKg = 9.0m,
            StockQuantity = 25m, ReservedQuantity = 0m, MinStockLevel = 8m,
            ShelfLocation = "KEMI-02", EnvironmentClass = ArticleEnvironmentClass.Inomhus,
            DimensionMm = null, EcoCertification = EcoCertification.SundaHusA,
            RequiresSafetyDataSheet = true, SafetyDataSheetCode = "SDB-2026-TAT"
        };
        var tatPrimer5 = new Article
        {
            Sku = "TAT-PRIMER-5", Name = "Tätskiktsprimer & Folielim 5L", Category = "Tätskikt & Kemi",
            Unit = "dunk", UnitPriceSek = 590m, WeightKg = 5.5m,
            StockQuantity = 18m, ReservedQuantity = 0m, MinStockLevel = 6m,
            ShelfLocation = "KEMI-03", EnvironmentClass = ArticleEnvironmentClass.Inomhus,
            DimensionMm = null, EcoCertification = EcoCertification.SundaHusA,
            RequiresSafetyDataSheet = true, SafetyDataSheetCode = "SDB-2026-PRM",
            RequiresPpe = true, RecommendedPpeSku = "PPE-HAND-KEM"
        };
        var rorMansch32 = new Article
        {
            Sku = "ROR-MANSCH-32", Name = "Rörmanschett Tätskikt 10–32mm", Category = "Tätskikt & Kemi",
            Unit = "st", UnitPriceSek = 72m, WeightKg = 0.05m,
            StockQuantity = 85m, ReservedQuantity = 0m, MinStockLevel = 20m,
            ShelfLocation = "KEMI-04", EnvironmentClass = ArticleEnvironmentClass.Inomhus,
            DimensionMm = "32mm", EcoCertification = EcoCertification.SundaHusB
        };
        var ppeMaskP3 = new Article
        {
            Sku = "PPE-MASK-P3", Name = "Andningsskydd Halvmask med P3/A2-filter", Category = "Skyddsutrustning (PPE)",
            Unit = "st", UnitPriceSek = 425m, WeightKg = 0.35m,
            StockQuantity = 9m, ReservedQuantity = 0m, MinStockLevel = 10m,
            ShelfLocation = "PPE-01", EnvironmentClass = ArticleEnvironmentClass.Alla,
            DimensionMm = null, EcoCertification = EcoCertification.EjKrav
        };
        var ppeHandKem = new Article
        {
            Sku = "PPE-HAND-KEM", Name = "Kemikalieskyddshandskar Nitril Klass III", Category = "Skyddsutrustning (PPE)",
            Unit = "par", UnitPriceSek = 95m, WeightKg = 0.15m,
            StockQuantity = 44m, ReservedQuantity = 0m, MinStockLevel = 15m,
            ShelfLocation = "PPE-02", EnvironmentClass = ArticleEnvironmentClass.Alla,
            DimensionMm = null, EcoCertification = EcoCertification.EjKrav
        };

        _db.Articles.AddRange(
            gipsStd13, gipsUte13, gipsVat13,
            reg45x95, regStal70, trallImp28,
            skrGips32, skrUteA4, ankBult12,
            spackGips10, fogRemsa75,
            pemSlang32, prkKop32, prkKop25, stodhylsa32, markdukN2,
            epoxiBruk5, tatFolie15, tatPrimer5, rorMansch32,
            ppeMaskP3, ppeHandKem);
        await _db.SaveChangesAsync(cancellationToken);

        // =====================================================================
        // 4. Accessory Rules (10 realistic construction domain rules)
        // =====================================================================
        var rules = new List<AccessoryRule>
        {
            new()
            {
                SourceArticleId = gipsStd13.Id, RequiredArticleId = skrGips32.Id,
                RuleType = AccessoryRuleType.ObligatorisktTillbehör, QuantityRatio = 0.05m, MinQuantity = 1m,
                Description = "1 förpackning gipsskruv (1000 st) per 20 gipsskivor, minst 1 fpk.", IsActive = true
            },
            new()
            {
                SourceArticleId = gipsStd13.Id, RequiredArticleId = fogRemsa75.Id,
                RuleType = AccessoryRuleType.RekommenderatTillbehör, QuantityRatio = 0.025m, MinQuantity = 1m,
                Description = "Pappersremsa krävs för sprickfri skarvspackling av gipsskivor.", IsActive = true
            },
            new()
            {
                SourceArticleId = gipsStd13.Id, RequiredArticleId = spackGips10.Id,
                RuleType = AccessoryRuleType.RekommenderatTillbehör, QuantityRatio = 0.05m, MinQuantity = 1m,
                Description = "Handspackel Medium Fin, beräknat ca 1 hink per 20 skivor.", IsActive = true
            },
            new()
            {
                SourceArticleId = pemSlang32.Id, RequiredArticleId = stodhylsa32.Id,
                RuleType = AccessoryRuleType.ObligatorisktTillbehör, QuantityRatio = 4.0m, MinQuantity = 4m,
                Description = "Rostfri stödhylsa 32mm är obligatorisk i varje PEM-koppling enligt Säker Vatten / AMA.", IsActive = true
            },
            new()
            {
                SourceArticleId = pemSlang32.Id, RequiredArticleId = prkKop32.Id,
                RuleType = AccessoryRuleType.ObligatorisktTillbehör, QuantityRatio = 4.0m, MinQuantity = 2m,
                Description = "PRK-koppling 32mm krävs för säker anslutning av PEM-slang 32mm.", IsActive = true
            },
            new()
            {
                SourceArticleId = pemSlang32.Id, RequiredArticleId = prkKop25.Id,
                RuleType = AccessoryRuleType.Inkompatibel, QuantityRatio = 1.0m, MinQuantity = 1m,
                Description = "PRK-koppling 25mm är inkompatibel med PEM-slang 32mm (dimensionskrock).", IsActive = true
            },
            new()
            {
                SourceArticleId = tatFolie15.Id, RequiredArticleId = tatPrimer5.Id,
                RuleType = AccessoryRuleType.ObligatorisktTillbehör, QuantityRatio = 0.5m, MinQuantity = 1m,
                Description = "Tätskiktsprimer & folielim krävs för BBV-godkänd montering av tätskiktsfolie.", IsActive = true
            },
            new()
            {
                SourceArticleId = tatFolie15.Id, RequiredArticleId = rorMansch32.Id,
                RuleType = AccessoryRuleType.RekommenderatTillbehör, QuantityRatio = 2.0m, MinQuantity = 2m,
                Description = "Rörmanschetter rekommenderas för samtliga rörgenomföringar i våtrum.", IsActive = true
            },
            new()
            {
                SourceArticleId = tatPrimer5.Id, RequiredArticleId = ppeHandKem.Id,
                RuleType = AccessoryRuleType.Skyddsutrustning, QuantityRatio = 1.0m, MinQuantity = 2m,
                Description = "Kemikalieskyddshandskar Nitril Klass III krävs enligt KMA vid arbete med tätskiktsprimer.", IsActive = true
            },
            new()
            {
                SourceArticleId = epoxiBruk5.Id, RequiredArticleId = ppeMaskP3.Id,
                RuleType = AccessoryRuleType.Skyddsutrustning, QuantityRatio = 0.5m, MinQuantity = 1m,
                Description = "Andningsskydd med P3/A2-filter krävs vid arbete med 2K epoxibruk (AFS 2011:19).", IsActive = true
            }
        };

        _db.AccessoryRules.AddRange(rules);
        await _db.SaveChangesAsync(cancellationToken);

        // =====================================================================
        // 5. Picklists (4 picklists across all lifecycle states)
        // =====================================================================

        // 5.1 PL-2026-001 (SHOWCASE DEMO PICKLIST: Utkast, EjGranskad!)
        // Running "Kör AI-granskning" immediately detects:
        // - Kritisk Dimensionskrock: PEM-SLANG-32 + PRK-KOP-25 -> REPLACE_ARTICLE PRK-KOP-32
        // - Kritisk SaknatTillbehör: missing STODHYLSA-32 -> ADD_ARTICLE 12 st
        // - Kritisk Miljöklassning: GIPS-STD-13 (Inomhus) on MarkAnlaggning -> REPLACE_ARTICLE GIPS-UTE-13
        // - Kritisk SaknatTillbehör: missing SKR-GIPS-32 -> ADD_ARTICLE 1 fpk
        // - Kritisk KmaSäkerhet: EPOXI-BRUK-5 missing PPE-MASK-P3 -> ADD_ARTICLE 2 st
        // - Varning KmaSäkerhet: SDB-2026-EPX unapproved on PRJ-2026-102 -> INFO_ONLY
        var pl1 = new Picklist
        {
            PicklistNumber = "PL-2026-001",
            ProjectId = prjMalmslatt.Id,
            Title = "VA-servis, brunnstätning & teknikbod etapp 2",
            CreatedBy = "Johan Lindqvist",
            Status = PicklistStatus.Utkast,
            NeededByDate = now.AddDays(2),
            Notes = "Leverans till norra schaktet kl 07:00. Kör AI-granskning före godkännande!",
            AiReviewStatus = AiReviewStatus.EjGranskad,
            CreatedAt = now.AddHours(-3),
            Items =
            {
                new PicklistItem { ArticleId = pemSlang32.Id, RequestedQuantity = 3m, UnitPriceSnapshotSek = pemSlang32.UnitPriceSek, ShelfLocationSnapshot = pemSlang32.ShelfLocation, Notes = "Huvudservis 32mm" },
                new PicklistItem { ArticleId = prkKop25.Id, RequestedQuantity = 12m, UnitPriceSnapshotSek = prkKop25.UnitPriceSek, ShelfLocationSnapshot = prkKop25.ShelfLocation, Notes = "Kopplingar till PEM-slang" },
                new PicklistItem { ArticleId = epoxiBruk5.Id, RequestedQuantity = 4m, UnitPriceSnapshotSek = epoxiBruk5.UnitPriceSek, ShelfLocationSnapshot = epoxiBruk5.ShelfLocation, Notes = "Tätning av betongbrunn" },
                new PicklistItem { ArticleId = gipsStd13.Id, RequestedQuantity = 10m, UnitPriceSnapshotSek = gipsStd13.UnitPriceSek, ShelfLocationSnapshot = gipsStd13.ShelfLocation, Notes = "Skivbeklädnad utvändig teknikbod" }
            }
        };
        pl1.TotalWeightKg = Math.Round(3m * pemSlang32.WeightKg + 12m * prkKop25.WeightKg + 4m * epoxiBruk5.WeightKg + 10m * gipsStd13.WeightKg, 2);
        pl1.TotalCostSek = Math.Round(3m * pemSlang32.UnitPriceSek + 12m * prkKop25.UnitPriceSek + 4m * epoxiBruk5.UnitPriceSek + 10m * gipsStd13.UnitPriceSek, 2);

        // 5.2 PL-2026-002 (AiGranskad with 2 open findings ready to demo 1-click apply/dismiss)
        var pl2 = new Picklist
        {
            PicklistNumber = "PL-2026-002",
            ProjectId = prjValla.Id,
            Title = "Våtrumssystem skötrum & tvättstuga",
            CreatedBy = "Sara Holm",
            Status = PicklistStatus.AiGranskad,
            NeededByDate = now.AddDays(3),
            Notes = "Leverans via lastkaj baksida. Kontrollera BBV-tillbehör.",
            AiReviewStatus = AiReviewStatus.AvvikelserHittade,
            LastAiReviewedAt = now.AddHours(-6),
            CreatedAt = now.AddDays(-1),
            Items =
            {
                new PicklistItem { ArticleId = tatFolie15.Id, RequestedQuantity = 4m, UnitPriceSnapshotSek = tatFolie15.UnitPriceSek, ShelfLocationSnapshot = tatFolie15.ShelfLocation, Notes = "Vägg och golv skötrum" },
                new PicklistItem { ArticleId = gipsVat13.Id, RequestedQuantity = 12m, UnitPriceSnapshotSek = gipsVat13.UnitPriceSek, ShelfLocationSnapshot = gipsVat13.ShelfLocation, Notes = "Utbytt via AI-granskning" }
            }
        };
        pl2.TotalWeightKg = Math.Round(4m * tatFolie15.WeightKg + 12m * gipsVat13.WeightKg, 2);
        pl2.TotalCostSek = Math.Round(4m * tatFolie15.UnitPriceSek + 12m * gipsVat13.UnitPriceSek, 2);

        // 5.3 PL-2026-003 (UnderPlock — approved with reserved stock & partial picks!)
        var pl3 = new Picklist
        {
            PicklistNumber = "PL-2026-003",
            ProjectId = prjEkbacken.Id,
            Title = "Innerväggar & skarvspackling plan 2",
            CreatedBy = "Anna Bergström",
            Status = PicklistStatus.UnderPlock,
            NeededByDate = now.AddDays(1),
            Notes = "Hiss tillgänglig 07:00–09:00. Märk pallar med Plan 2.",
            AiReviewStatus = AiReviewStatus.Godkänd,
            LastAiReviewedAt = now.AddDays(-1).AddHours(-2),
            CreatedAt = now.AddDays(-2),
            Items =
            {
                new PicklistItem { ArticleId = gipsStd13.Id, RequestedQuantity = 20m, PickedQuantity = 20m, UnitPriceSnapshotSek = gipsStd13.UnitPriceSek, ShelfLocationSnapshot = gipsStd13.ShelfLocation, Notes = "Plockad på skivvagn" },
                new PicklistItem { ArticleId = reg45x95.Id, RequestedQuantity = 30m, PickedQuantity = 15m, UnitPriceSnapshotSek = reg45x95.UnitPriceSek, ShelfLocationSnapshot = reg45x95.ShelfLocation, Notes = "Halva buntet plockat" },
                new PicklistItem { ArticleId = skrGips32.Id, RequestedQuantity = 4m, PickedQuantity = 4m, UnitPriceSnapshotSek = skrGips32.UnitPriceSek, ShelfLocationSnapshot = skrGips32.ShelfLocation, Notes = "Plockad från B-01-01" },
                new PicklistItem { ArticleId = spackGips10.Id, RequestedQuantity = 3m, PickedQuantity = 0m, UnitPriceSnapshotSek = spackGips10.UnitPriceSek, ShelfLocationSnapshot = spackGips10.ShelfLocation },
                new PicklistItem { ArticleId = fogRemsa75.Id, RequestedQuantity = 2m, PickedQuantity = 0m, UnitPriceSnapshotSek = fogRemsa75.UnitPriceSek, ShelfLocationSnapshot = fogRemsa75.ShelfLocation }
            }
        };
        pl3.TotalWeightKg = Math.Round(20m * gipsStd13.WeightKg + 30m * reg45x95.WeightKg + 4m * skrGips32.WeightKg + 3m * spackGips10.WeightKg + 2m * fogRemsa75.WeightKg, 2);
        pl3.TotalCostSek = Math.Round(20m * gipsStd13.UnitPriceSek + 30m * reg45x95.UnitPriceSek + 4m * skrGips32.UnitPriceSek + 3m * spackGips10.UnitPriceSek + 2m * fogRemsa75.UnitPriceSek, 2);

        // 5.4 PL-2026-004 (Levererad — completed delivery, Uttag ledger, 1 sample return + ready for more returns!)
        var pl4 = new Picklist
        {
            PicklistNumber = "PL-2026-004",
            ProjectId = prjTornby.Id,
            Title = "Vindskydd, trall & utomhusinfästning fasad väst",
            CreatedBy = "Erik Lindholm",
            Status = PicklistStatus.Levererad,
            NeededByDate = now.AddDays(-2),
            Notes = "Lossad med kranbil vid gavel väst.",
            AiReviewStatus = AiReviewStatus.Godkänd,
            LastAiReviewedAt = now.AddDays(-4),
            CreatedAt = now.AddDays(-5),
            Items =
            {
                new PicklistItem { ArticleId = gipsUte13.Id, RequestedQuantity = 40m, PickedQuantity = 40m, ReturnedQuantity = 0m, UnitPriceSnapshotSek = gipsUte13.UnitPriceSek, ShelfLocationSnapshot = gipsUte13.ShelfLocation },
                new PicklistItem { ArticleId = trallImp28.Id, RequestedQuantity = 60m, PickedQuantity = 60m, ReturnedQuantity = 4m, UnitPriceSnapshotSek = trallImp28.UnitPriceSek, ShelfLocationSnapshot = trallImp28.ShelfLocation, Notes = "4 st obrutna längder returnerade" },
                new PicklistItem { ArticleId = skrUteA4.Id, RequestedQuantity = 12m, PickedQuantity = 12m, ReturnedQuantity = 0m, UnitPriceSnapshotSek = skrUteA4.UnitPriceSek, ShelfLocationSnapshot = skrUteA4.ShelfLocation },
                new PicklistItem { ArticleId = ankBult12.Id, RequestedQuantity = 8m, PickedQuantity = 8m, ReturnedQuantity = 0m, UnitPriceSnapshotSek = ankBult12.UnitPriceSek, ShelfLocationSnapshot = ankBult12.ShelfLocation },
                new PicklistItem { ArticleId = markdukN2.Id, RequestedQuantity = 2m, PickedQuantity = 2m, ReturnedQuantity = 0m, UnitPriceSnapshotSek = markdukN2.UnitPriceSek, ShelfLocationSnapshot = markdukN2.ShelfLocation }
            }
        };
        pl4.TotalWeightKg = Math.Round(40m * gipsUte13.WeightKg + 60m * trallImp28.WeightKg + 12m * skrUteA4.WeightKg + 8m * ankBult12.WeightKg + 2m * markdukN2.WeightKg, 2);
        pl4.TotalCostSek = Math.Round(40m * gipsUte13.UnitPriceSek + 60m * trallImp28.UnitPriceSek + 12m * skrUteA4.UnitPriceSek + 8m * ankBult12.UnitPriceSek + 2m * markdukN2.UnitPriceSek, 2);

        _db.Picklists.AddRange(pl1, pl2, pl3, pl4);
        await _db.SaveChangesAsync(cancellationToken);

        // =====================================================================
        // 6. Seeded AI Review Findings (2 open on PL-2026-002 + historical resolved)
        // =====================================================================
        var seededFindings = new List<AiReviewFinding>
        {
            // PL-2026-002: 2 OPEN findings ready for instant 1-click Apply/Dismiss demo!
            new()
            {
                PicklistId = pl2.Id,
                ReviewRunId = "run-seed-pl002",
                Severity = FindingSeverity.Kritisk,
                Category = FindingCategory.SaknatTillbehör,
                Source = FindingSource.Regelmotor,
                Title = "Saknat obligatoriskt tillbehör: Tätskiktsprimer & Folielim 5L",
                Explanation = "Tätskiktsfolie Våtrum 1x15m (4 rulle) kräver 2 dunk av Tätskiktsprimer & Folielim 5L för BBV-godkänd montering enligt tillbehörsregel.",
                SuggestedActionType = SuggestedActionType.ADD_ARTICLE,
                TargetArticleId = tatPrimer5.Id,
                SuggestedQuantity = 2m,
                Confidence = 0.98m,
                ResolutionStatus = FindingResolutionStatus.Öppen
            },
            new()
            {
                PicklistId = pl2.Id,
                ReviewRunId = "run-seed-pl002",
                Severity = FindingSeverity.Förslag,
                Category = FindingCategory.SaknatTillbehör,
                Source = FindingSource.Regelmotor,
                Title = "Rekommenderat tillbehör saknas: Rörmanschett Tätskikt 10–32mm",
                Explanation = "Tätskiktsfolie Våtrum 1x15m (4 rulle) rekommenderar 8 st Rörmanschett Tätskikt 10–32mm för täta rörgenomföringar i skötrummet.",
                SuggestedActionType = SuggestedActionType.ADD_ARTICLE,
                TargetArticleId = rorMansch32.Id,
                SuggestedQuantity = 8m,
                Confidence = 0.89m,
                ResolutionStatus = FindingResolutionStatus.Öppen
            },
            // PL-2026-002: 1 previously applied finding
            new()
            {
                PicklistId = pl2.Id,
                ReviewRunId = "run-seed-pl002-prev",
                Severity = FindingSeverity.Kritisk,
                Category = FindingCategory.Miljöklassning,
                Source = FindingSource.Hybrid,
                Title = "Våtrumsskiva rekommenderas i stället för standardgips",
                Explanation = "Projekt Valla Förskola avser våtrumsrenovering. Standardgips byttes till glasfiberarmerad våtrumsskiva (SundaHus A).",
                SuggestedActionType = SuggestedActionType.REPLACE_ARTICLE,
                TargetArticleId = gipsStd13.Id,
                ReplacementArticleId = gipsVat13.Id,
                SuggestedQuantity = 12m,
                Confidence = 0.97m,
                ResolutionStatus = FindingResolutionStatus.Åtgärdad,
                ResolutionNote = "Utbytt till våtrumsskiva SundaHus A via 1-klick.",
                ResolvedBy = "Sara Holm",
                ResolvedAt = now.AddHours(-7)
            },
            // PL-2026-003: Historical applied findings
            new()
            {
                PicklistId = pl3.Id,
                ReviewRunId = "run-seed-pl003",
                Severity = FindingSeverity.Kritisk,
                Category = FindingCategory.SaknatTillbehör,
                Source = FindingSource.Regelmotor,
                Title = "Saknat obligatoriskt tillbehör: Gipsskruv 3,9x32mm Fosfaterad (1000-pack)",
                Explanation = "20 gipsskivor kräver minst 1 fpk gipsskruv enligt domänregel. Lagt till för komplett innerväggsmontage.",
                SuggestedActionType = SuggestedActionType.ADD_ARTICLE,
                TargetArticleId = skrGips32.Id,
                SuggestedQuantity = 4m,
                Confidence = 0.98m,
                ResolutionStatus = FindingResolutionStatus.Åtgärdad,
                ResolutionNote = "Lagt till 4 fpk inkl. reserv för kompletteringsväggar.",
                ResolvedBy = "Anna Bergström",
                ResolvedAt = now.AddDays(-1).AddHours(-1)
            },
            // PL-2026-004: Historical applied findings (shows concrete prevented cost on Dashboard!)
            new()
            {
                PicklistId = pl4.Id,
                ReviewRunId = "run-seed-pl004",
                Severity = FindingSeverity.Kritisk,
                Category = FindingCategory.Miljöklassning,
                Source = FindingSource.Regelmotor,
                Title = "Inomhusartikel på Utomhus-projekt: Gipsskiva Standard",
                Explanation = "Projekt Tornby Hallbyggnad är ett utomhusprojekt. Standardgips ersattes med Utomhusgips Vindskydd 13mm.",
                SuggestedActionType = SuggestedActionType.REPLACE_ARTICLE,
                TargetArticleId = gipsStd13.Id,
                ReplacementArticleId = gipsUte13.Id,
                SuggestedQuantity = 40m,
                Confidence = 0.96m,
                ResolutionStatus = FindingResolutionStatus.Åtgärdad,
                ResolutionNote = "Bytte till Utomhusgips Vindskydd före leverans.",
                ResolvedBy = "Erik Lindholm",
                ResolvedAt = now.AddDays(-4)
            },
            new()
            {
                PicklistId = pl4.Id,
                ReviewRunId = "run-seed-pl004",
                Severity = FindingSeverity.Varning,
                Category = FindingCategory.Miljöklassning,
                Source = FindingSource.Regelmotor,
                Title = "Fasadskruv kräver rostfri A4-klassning för C4-miljö",
                Explanation = "Fosfaterad skruv ersattes med Fasad- & Trallskruv Rostfri A4 (12 fpk) för korrosivitetsklass C4.",
                SuggestedActionType = SuggestedActionType.REPLACE_ARTICLE,
                TargetArticleId = skrGips32.Id,
                ReplacementArticleId = skrUteA4.Id,
                SuggestedQuantity = 12m,
                Confidence = 0.95m,
                ResolutionStatus = FindingResolutionStatus.Åtgärdad,
                ResolutionNote = "Uppgraderad till rostfri A4 via 1-klick.",
                ResolvedBy = "Erik Lindholm",
                ResolvedAt = now.AddDays(-4)
            }
        };

        _db.AiReviewFindings.AddRange(seededFindings);
        await _db.SaveChangesAsync(cancellationToken);

        // =====================================================================
        // 7. Transport Orders (1 delivered for PL-2026-004, 1 planned for PL-2026-003)
        // =====================================================================
        var tr1 = new TransportOrder
        {
            TransportNumber = "TR-2026-001",
            PicklistId = pl4.Id,
            ProjectId = prjTornby.Id,
            VehicleName = "Kranbil Volvo FH (ABC 123)",
            VehicleMaxWeightKg = 12000m,
            DriverName = "Per Svensson",
            PlannedDate = now.AddDays(-2).AddHours(-4),
            DeliveryAddress = prjTornby.SiteAddress,
            Status = TransportStatus.Levererad,
            TotalWeightKg = pl4.TotalWeightKg,
            RecipientSignature = "Erik Lindholm (Platschef)",
            DeliveredAt = now.AddDays(-2).AddHours(-2)
        };

        var tr2 = new TransportOrder
        {
            TransportNumber = "TR-2026-002",
            PicklistId = pl3.Id,
            ProjectId = prjEkbacken.Id,
            VehicleName = "Flakbil Mercedes Sprinter (LMN 456)",
            VehicleMaxWeightKg = 1400m,
            DriverName = "Karin Nyström",
            PlannedDate = now.AddDays(1),
            DeliveryAddress = prjEkbacken.SiteAddress,
            Status = TransportStatus.Planerad,
            TotalWeightKg = pl3.TotalWeightKg
        };

        _db.TransportOrders.AddRange(tr1, tr2);
        await _db.SaveChangesAsync(cancellationToken);

        // =====================================================================
        // 8. Stock Movements (Append-Only Ledger matching all seeded states)
        // =====================================================================
        var movements = new List<StockMovement>
        {
            // Recent restocks
            new() { ArticleId = gipsStd13.Id, MovementType = StockMovementType.Inleverans, QuantityDelta = 120m, ResultingStock = 260m, UnitCostSek = 119m, PerformedBy = "Marcus Ek", Note = "Inleverans Beijer Byggmaterial, följesedel #88412", CreatedAt = now.AddDays(-6) },
            new() { ArticleId = pemSlang32.Id, MovementType = StockMovementType.Inleverans, QuantityDelta = 10m, ResultingStock = 22m, UnitCostSek = 1390m, PerformedBy = "Marcus Ek", Note = "Inleverans Ahlsell VA, följesedel #55291", CreatedAt = now.AddDays(-5) },
            new() { ArticleId = epoxiBruk5.Id, MovementType = StockMovementType.Inleverans, QuantityDelta = 12m, ResultingStock = 19m, UnitCostSek = 895m, PerformedBy = "Marcus Ek", Note = "Kemi-inleverans inkl. SDB-2026-EPX", CreatedAt = now.AddDays(-4) },

            // PL-2026-004 Dispatched (Uttag)
            new() { ArticleId = gipsUte13.Id, PicklistId = pl4.Id, MovementType = StockMovementType.Uttag, QuantityDelta = -40m, ResultingStock = 140m, UnitCostSek = 189m, PerformedBy = "Marcus Ek", Note = "Utleverans PL-2026-004 till PRJ-2026-103", CreatedAt = now.AddDays(-2).AddHours(-5) },
            new() { ArticleId = trallImp28.Id, PicklistId = pl4.Id, MovementType = StockMovementType.Uttag, QuantityDelta = -60m, ResultingStock = 216m, UnitCostSek = 112m, PerformedBy = "Marcus Ek", Note = "Utleverans PL-2026-004 till PRJ-2026-103", CreatedAt = now.AddDays(-2).AddHours(-5) },
            new() { ArticleId = skrUteA4.Id, PicklistId = pl4.Id, MovementType = StockMovementType.Uttag, QuantityDelta = -12m, ResultingStock = 48m, UnitCostSek = 245m, PerformedBy = "Marcus Ek", Note = "Utleverans PL-2026-004 till PRJ-2026-103", CreatedAt = now.AddDays(-2).AddHours(-5) },
            new() { ArticleId = ankBult12.Id, PicklistId = pl4.Id, MovementType = StockMovementType.Uttag, QuantityDelta = -8m, ResultingStock = 28m, UnitCostSek = 390m, PerformedBy = "Marcus Ek", Note = "Utleverans PL-2026-004 till PRJ-2026-103", CreatedAt = now.AddDays(-2).AddHours(-5) },
            new() { ArticleId = markdukN2.Id, PicklistId = pl4.Id, MovementType = StockMovementType.Uttag, QuantityDelta = -2m, ResultingStock = 14m, UnitCostSek = 1890m, PerformedBy = "Marcus Ek", Note = "Utleverans PL-2026-004 till PRJ-2026-103", CreatedAt = now.AddDays(-2).AddHours(-5) },

            // PL-2026-004 Return (Retur: 4 x TRALL-IMP-28)
            new() { ArticleId = trallImp28.Id, PicklistId = pl4.Id, MovementType = StockMovementType.Retur, QuantityDelta = 4m, ResultingStock = 220m, UnitCostSek = 112m, PerformedBy = "Erik Lindholm", Note = "Retur från Tornby Hallbyggnad: 4 st oanvända obrutna trallängder", CreatedAt = now.AddDays(-1).AddHours(-8) },

            // PL-2026-003 Reservations (UnderPlock)
            new() { ArticleId = gipsStd13.Id, PicklistId = pl3.Id, MovementType = StockMovementType.Reservation, QuantityDelta = 0m, ReservedDelta = 20m, ResultingStock = 260m, UnitCostSek = 119m, PerformedBy = "Anna Bergström", Note = "Reserverad vid godkännande av PL-2026-003", CreatedAt = now.AddDays(-1) },
            new() { ArticleId = reg45x95.Id, PicklistId = pl3.Id, MovementType = StockMovementType.Reservation, QuantityDelta = 0m, ReservedDelta = 30m, ResultingStock = 180m, UnitCostSek = 148m, PerformedBy = "Anna Bergström", Note = "Reserverad vid godkännande av PL-2026-003", CreatedAt = now.AddDays(-1) },
            new() { ArticleId = skrGips32.Id, PicklistId = pl3.Id, MovementType = StockMovementType.Reservation, QuantityDelta = 0m, ReservedDelta = 4m, ResultingStock = 16m, UnitCostSek = 165m, PerformedBy = "Anna Bergström", Note = "Reserverad vid godkännande av PL-2026-003", CreatedAt = now.AddDays(-1) },
            new() { ArticleId = spackGips10.Id, PicklistId = pl3.Id, MovementType = StockMovementType.Reservation, QuantityDelta = 0m, ReservedDelta = 3m, ResultingStock = 36m, UnitCostSek = 275m, PerformedBy = "Anna Bergström", Note = "Reserverad vid godkännande av PL-2026-003", CreatedAt = now.AddDays(-1) },
            new() { ArticleId = fogRemsa75.Id, PicklistId = pl3.Id, MovementType = StockMovementType.Reservation, QuantityDelta = 0m, ReservedDelta = 2m, ResultingStock = 14m, UnitCostSek = 89m, PerformedBy = "Anna Bergström", Note = "Reserverad vid godkännande av PL-2026-003", CreatedAt = now.AddDays(-1) }
        };

        _db.StockMovements.AddRange(movements);
        await _db.SaveChangesAsync(cancellationToken);

        // =====================================================================
        // 9. Integration Sync Logs (incl. 1 FAILED Fortnox log ready for Retry!)
        // =====================================================================
        var syncLogs = new List<IntegrationSyncLog>
        {
            new()
            {
                SystemName = IntegrationSystemName.AiTjanst,
                EventType = "PicklistAiReview",
                ReferenceId = "PL-2026-004",
                Status = IntegrationSyncStatus.Synkad,
                Attempts = 1,
                PayloadJson = "{\"picklistNumber\":\"PL-2026-004\",\"mode\":\"Hybrid Lokal\",\"totalFindings\":2,\"criticalCount\":1}",
                ResponseMessage = "Hybrid Lokal regelmotor slutförd: 2 fynd (1 kritiskt) identifierade och åtgärdade.",
                CreatedAt = now.AddDays(-4),
                LastAttemptAt = now.AddDays(-4)
            },
            new()
            {
                SystemName = IntegrationSystemName.FortnoxEkonomi,
                EventType = "PicklistDispatched",
                ReferenceId = "PL-2026-004",
                Status = IntegrationSyncStatus.Synkad,
                Attempts = 1,
                PayloadJson = "{\"projectCode\":\"PRJ-2026-103\",\"picklistNumber\":\"PL-2026-004\",\"amountSek\":24120.0}",
                ResponseMessage = "Verifikation #A-2026-408 bokförd i Fortnox Ekonomi (simulerad).",
                CreatedAt = now.AddDays(-2).AddHours(-5),
                LastAttemptAt = now.AddDays(-2).AddHours(-5)
            },
            new()
            {
                SystemName = IntegrationSystemName.KmaPlattform,
                EventType = "DeliverySignedKma",
                ReferenceId = "TR-2026-001",
                Status = IntegrationSyncStatus.Synkad,
                Attempts = 1,
                PayloadJson = "{\"projectCode\":\"PRJ-2026-103\",\"transportNumber\":\"TR-2026-001\",\"recipientSignature\":\"Erik Lindholm (Platschef)\"}",
                ResponseMessage = "Leveranskvittens och materialintyg registrerade i KMA-plattformen.",
                CreatedAt = now.AddDays(-2).AddHours(-2),
                LastAttemptAt = now.AddDays(-2).AddHours(-2)
            },
            new()
            {
                SystemName = IntegrationSystemName.TransportApi,
                EventType = "TransportBooked",
                ReferenceId = "TR-2026-002",
                Status = IntegrationSyncStatus.Synkad,
                Attempts = 1,
                PayloadJson = "{\"transportNumber\":\"TR-2026-002\",\"picklistNumber\":\"PL-2026-003\",\"totalWeightKg\":737.5}",
                ResponseMessage = "Fraktsedel #NSH-2026-8821 skapad hos Transport-API (simulerad).",
                CreatedAt = now.AddDays(-1).AddHours(-1),
                LastAttemptAt = now.AddDays(-1).AddHours(-1)
            },
            new()
            {
                SystemName = IntegrationSystemName.AiTjanst,
                EventType = "PicklistAiReview",
                ReferenceId = "PL-2026-003",
                Status = IntegrationSyncStatus.Synkad,
                Attempts = 1,
                PayloadJson = "{\"picklistNumber\":\"PL-2026-003\",\"mode\":\"Hybrid Lokal\",\"totalFindings\":1,\"criticalCount\":1}",
                ResponseMessage = "Hybrid Lokal regelmotor slutförd: 1 saknat tillbehör åtgärdat före godkännande.",
                CreatedAt = now.AddDays(-1).AddHours(-2),
                LastAttemptAt = now.AddDays(-1).AddHours(-2)
            },
            new()
            {
                SystemName = IntegrationSystemName.AiTjanst,
                EventType = "PicklistAiReview",
                ReferenceId = "PL-2026-002",
                Status = IntegrationSyncStatus.Synkad,
                Attempts = 1,
                PayloadJson = "{\"picklistNumber\":\"PL-2026-002\",\"mode\":\"Hybrid Lokal\",\"totalFindings\":2,\"criticalCount\":1}",
                ResponseMessage = "Hybrid Lokal regelmotor slutförd: 2 öppna fynd (1 kritiskt saknat tätskiktstillbehör).",
                CreatedAt = now.AddHours(-6),
                LastAttemptAt = now.AddHours(-6)
            },
            // FAILED Fortnox entry ready to demonstrate the Retry button!
            new()
            {
                SystemName = IntegrationSystemName.FortnoxEkonomi,
                EventType = "MaterialReturnCredit",
                ReferenceId = "PL-2026-004",
                Status = IntegrationSyncStatus.Misslyckad,
                Attempts = 1,
                PayloadJson = "{\"projectCode\":\"PRJ-2026-103\",\"picklistNumber\":\"PL-2026-004\",\"creditedAmountSek\":-448.0,\"returnedSku\":\"TRALL-IMP-28\",\"quantity\":4}",
                ResponseMessage = "Fortnox API svarade HTTP 503 Service Unavailable (rate limit överskriden). Klicka på 'Försök igen' för att bokföra kreditverifikationen.",
                CreatedAt = now.AddHours(-2),
                LastAttemptAt = now.AddHours(-2)
            }
        };

        _db.IntegrationSyncLogs.AddRange(syncLogs);
        await _db.SaveChangesAsync(cancellationToken);
    }

    /// <summary>
    /// The database is created with EnsureCreated (no migrations), which never changes an
    /// existing file. Columns added after a database was created are added here, so an
    /// existing local byggkma.db keeps working without being deleted.
    /// </summary>
    private async Task UpgradeSchemaAsync(CancellationToken cancellationToken)
    {
        if (!_db.Database.IsSqlite())
        {
            return;
        }

        var connection = _db.Database.GetDbConnection();
        if (connection.State != System.Data.ConnectionState.Open)
        {
            await connection.OpenAsync(cancellationToken);
        }

        var stockMovementColumns = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        await using (var command = connection.CreateCommand())
        {
            command.CommandText = "PRAGMA table_info('StockMovements');";
            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                stockMovementColumns.Add(reader.GetString(1));
            }
        }

        if (stockMovementColumns.Count > 0 && !stockMovementColumns.Contains("ReservedDelta"))
        {
            // Before ReservedDelta existed, a reservation was stored as a negative QuantityDelta
            // although no stock left the shelf. Move that amount to ReservedDelta, and record the
            // matching release on the dispatch (Uttag) rows of the same list and article.
            await _db.Database.ExecuteSqlRawAsync(
                """
                ALTER TABLE "StockMovements" ADD COLUMN "ReservedDelta" TEXT NOT NULL DEFAULT '0.0';

                UPDATE "StockMovements"
                SET "ReservedDelta" = CAST(-CAST("QuantityDelta" AS REAL) AS TEXT),
                    "QuantityDelta" = '0.0'
                WHERE "MovementType" = 'Reservation';

                UPDATE "StockMovements"
                SET "ReservedDelta" = (
                    SELECT CAST(-SUM(CAST(r."ReservedDelta" AS REAL)) AS TEXT)
                    FROM "StockMovements" AS r
                    WHERE r."MovementType" = 'Reservation'
                      AND r."PicklistId" = "StockMovements"."PicklistId"
                      AND r."ArticleId" = "StockMovements"."ArticleId")
                WHERE "MovementType" = 'Uttag'
                  AND "PicklistId" IS NOT NULL
                  AND EXISTS (
                    SELECT 1 FROM "StockMovements" AS r
                    WHERE r."MovementType" = 'Reservation'
                      AND r."PicklistId" = "StockMovements"."PicklistId"
                      AND r."ArticleId" = "StockMovements"."ArticleId");
                """,
                cancellationToken);
        }
    }
}
