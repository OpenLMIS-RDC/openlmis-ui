# Changelog

All notable changes to OpenLMIS UI are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- FM-221: RDC branding (DRC map, ministry lockup, LOGIMEV wordmark, flag colours) with the long system caption on sign-in and at the top of Home; the app is named RDC OpenLMIS.
- FM-221: RDC French requisition column labels and definitions, and French report parameter labels.
- FM-221: Requisition header shows Geographic Level, Geographic Zone, Created At and Latest Status Change (ODRC-91, ODRC-106).
- FM-221: Shipment shows the ordered quantity in packs and doses, with the other quantities in packs only; Proof of Delivery shows the shipped date, shipped doses, Gap and Gap Reason and bounds the received date (ODRC-87, ODRC-90, ODRC-155, ODRC-158).
- FM-221: VVM stages 3 and 4 (ODRC-66).
- FM-221: Manufacture date on new lots, and Manufacture Date and Manufacturer columns on stock screens and Physical Inventory (ODRC-64, ODRC-116).
- FM-221: Add Lot on the Lots page (ODRC-124).
- FM-221: Google Analytics 4 through the `GOOGLE_ANALYTICS_GA4_TAG` runtime setting.

### Changed

- FM-221: RDC wording in English, French, Portuguese, Spanish and Arabic.
- FM-221: Issue and Receive always require a reason (ODRC-94); stock pickers no longer offer a lotless choice (ODRC-89).
- FM-221: Report parameters load linked choices without a parent, accept lookup URLs with a query and refuse future dates (ODRC-100, ODRC-148).
- FM-221: The Home open-orders count leaves out In Route orders (ODRC-101).

### Removed

- FM-221: District column on View Orders (ODRC-79) and the system notifications control in the header.
