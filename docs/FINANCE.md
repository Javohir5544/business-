# Financial methodology

All numbers come from `src/lib/finance/engine.ts`: a pure, deterministic function with no AI involved. The same inputs always give the same outputs. A missing input is never guessed. Calculations that need it return `null`, and the input is listed under *missing*.

## Revenue formulas (by category)

| Model | Monthly revenue |
|---|---|
| Restaurant, coffee shop, retail, grocery, beauty | daily customers × average check × operating days |
| Online store | orders × average order value |
| Manufacturing / default | units × price |
| Agriculture | hectares × yield (t/ha) × harvests ÷ 12 × price per tonne |
| Poultry | eggs per day × days × price per egg |
| Education | paying students × monthly fee |
| IT services | billable hours × hourly rate |
| Construction | contracts × average contract value |

Variable cost per unit = price × variable-cost %, or the unit cost entered directly. Several products use a sales-mix weighted average.

## Monthly P&L

```
Revenue        = Σ price × volume × volumeFactor(month)
COGS           = Σ unit cost × volume
Gross profit   = Revenue − COGS
OpEx           = rent (only if not owned) or maintenance + payroll × (1 + employer contribution) + utilities + … + custom lines
EBITDA         = Gross profit − OpEx
Depreciation   = depreciable startup items ÷ (useful life × 12)
Interest       = annuity schedule on the loan balance
Profit before tax = EBITDA − Depreciation − Interest
Tax            = turnover regime: Revenue × rate · profit regime: max(0, PBT) × rate · none: 0 · unknown rate: null
Net profit     = PBT − Tax
```

Years 2–5 apply annual volume growth, fixed-cost inflation and price inflation (all editable assumptions, default 0%).

## Cash flow

```
Operating cash flow = EBITDA − Tax          (depreciation is non-cash)
Net cash flow       = Operating CF − Interest − Loan principal
Cumulative position = −Startup investment + Σ Operating cash flow   (investment-recovery view;
                      financing flows are shown separately in Net cash flow)
```

## Break-even (weighted contribution margin)

```
Contribution margin ratio = 1 − variable costs ÷ revenue − turnover tax rate
Break-even revenue / month = monthly fixed cash costs ÷ CM ratio
Break-even units = break-even revenue ÷ weighted average price ; per day = units ÷ operating days
Safety margin = (steady-state revenue − break-even revenue) ÷ steady-state revenue
```

## Payback

The month in which cumulative operating cash flow (starting from −startup investment) reaches zero, interpolated within the month, over a 60-month horizon. If it is never reached, the result is "not recovered within 5 years". It is not based on accounting profit.

## Scenarios

Each scenario multiplies the base inputs:

| | Volume | Price | Variable cost | Fixed cost | Startup | Growth Δ |
|---|---|---|---|---|---|---|
| Conservative | 0.80 | 1.00 | 1.05 | 1.05 | 1.10 | −2 pp |
| Base | 1 | 1 | 1 | 1 | 1 | 0 |
| Optimistic | 1.20 | 1.00 | 0.97 | 1.00 | 1.00 | +2 pp |

All multipliers can be edited per project. Scenario results are labelled as hypothetical.

## Reference case (tested)

`tests/finance-engine.test.ts` checks a hand-computed coffee shop:
- Inputs: 3,000 tickets × 25,000 UZS, unit cost 8,000; rent 10M, utilities 2M, payroll 15M + 12%; equipment 100M and renovation 50M over 5 years; working capital 30M; turnover tax 4%.
- Revenue 75M; COGS 24M; EBITDA 22.2M; depreciation 2.5M; net profit 16.7M; operating CF 19.2M.
- Payback 9.375 months; break-even revenue 45M = 1,800 units = 60 per day; CM ratio 0.64; safety margin 40%.
