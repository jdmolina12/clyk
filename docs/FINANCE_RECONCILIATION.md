# Commission and reconciliation — PR 47

- Configure CLYK_COMMISSION_BPS in Vercel only after agreeing the platform commission. Basis points: 100 = 1%, 500 = 5%, 0 = explicitly no commission. No default is applied.
- As admin open /finanzas?admin=1 and initialize or update the ledger. This extends FinancialLedger with four columns; existing movements retain their original gross payout (no retroactive commission).
- New manually verified external receipts record gross, commission rate at the time of recording, commission in cents, net and source. The receipt and booking paid status are written in one Sheets batchUpdate. The recorded rate never changes retroactively when the environment variable changes.
- Only the net amount is eligible for settlement, after the booking and ledger match and the current bank revision is approved. Transfers are performed outside Clyk and recorded manually, never executed by the application.
- The reconciliation screen identifies booking/ledger mismatches. The repair action only marks a previously unpaid, completed booking paid if the existing ledger entry matches business, currency and amount. Other discrepancies require manual investigation.
- UAT Yappy orders are not real receipts and must never be entered into this ledger. Production Yappy notifications are not integrated into the real ledger yet. Gateway fees, taxes, refunds and chargebacks are not included in the commission calculation. Validate the marketplace agreement, fee allocation, cancellation/refund rules and shared-lock recovery before accepting actual money.
- Test with synthetic records and credentials. Do not modify live customer or bank records to simulate a payment.
