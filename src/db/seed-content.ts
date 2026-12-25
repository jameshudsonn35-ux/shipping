export const SLIDES = [
  {
    headline: "Delivering possibilities across every border.",
    description: "Book international courier and freight in minutes, with duties, fuel and handling itemised before you pay.",
    image: "/images/hero1.jpg",
    imageAlt: "Parcels being loaded into a cargo aircraft at golden hour",
    primaryLabel: "Ship a package",
    primaryHref: "/dashboard/book",
    secondaryLabel: "Explore shipping services",
    secondaryHref: "/services",
  },
  {
    headline: "From your doorstep to anywhere we fly.",
    description: "Choose a pickup window and a courier collects from your home, shop or office.",
    image: "/images/hero2.jpg",
    imageAlt: "Black delivery van driving along a coastal road in the morning",
    primaryLabel: "Schedule a pickup",
    primaryHref: "/dashboard/book",
    secondaryLabel: "Calculate a price",
    secondaryHref: "/calculator",
  },
  {
    headline: "Your world is closer than you think.",
    description: "Senders and recipients follow the same record, from the first scan to the signature at the door.",
    image: "/images/hero3.jpg",
    imageAlt: "Courier handing a parcel to a customer at the front door",
    primaryLabel: "Track your shipment",
    primaryHref: "/track",
    secondaryLabel: "See where we deliver",
    secondaryHref: "/coverage",
  },
  {
    headline: "Every package has a destination. We get it there.",
    description: "Sorted, documented and scanned at each facility, so you always know the last confirmed location.",
    image: "/images/hero4.jpg",
    imageAlt: "Worker scanning parcels on a sorting conveyor",
    primaryLabel: "Ship a package",
    primaryHref: "/dashboard/book",
    secondaryLabel: "Shipping for business",
    secondaryHref: "/business",
  },
];

export const SERVICES = [
  { slug: "international-express", name: "International Express", icon: "plane", summary: "Priority air for parcels that cannot wait.", description: "Your parcel moves on the first available flight and is handled ahead of standard freight at each facility. Suited to urgent samples, spare parts and gifts with a date attached.", method: "Air", scope: "international", minDays: 2, maxDays: 5, maxWeightKg: "70", maxLengthCm: 120, volumetricDivisor: 5000, limitations: "Up to 70 kg per shipment and 120 cm on the longest side. Lithium batteries only when installed in equipment." },
  { slug: "international-standard", name: "International Standard", icon: "globe", summary: "The balanced choice for everyday parcels abroad.", description: "Consolidated air and road transport that keeps the price down while every facility scan stays visible. A good fit for online orders and personal parcels.", method: "Air and road", scope: "international", minDays: 6, maxDays: 12, maxWeightKg: "70", maxLengthCm: 150, volumetricDivisor: 5000, limitations: "Up to 70 kg per shipment and 150 cm on the longest side." },
  { slug: "document-delivery", name: "Document Delivery", icon: "file", summary: "Contracts, passports and certificates by air.", description: "Paper documents travel in sealed envelopes with a signature option. No customs value is needed for personal or business paperwork.", method: "Air", scope: "international", minDays: 2, maxDays: 4, maxWeightKg: "2.5", maxLengthCm: 45, volumetricDivisor: 5000, documentsOnly: true, limitations: "Paper documents only, up to 2.5 kg. No cash, cards or valuables." },
  { slug: "domestic-courier", name: "Domestic Courier", icon: "truck", summary: "Door to door within the same country.", description: "Collected by our own drivers and delivered inside the same country, with no customs step.", method: "Road", scope: "domestic", minDays: 1, maxDays: 3, maxWeightKg: "50", maxLengthCm: 180, volumetricDivisor: 6000, limitations: "Up to 50 kg per shipment and 180 cm on the longest side." },
  { slug: "air-freight", name: "Air Freight", icon: "boxes", summary: "Heavy and palletised cargo by air.", description: "For shipments above parcel size. Priced on the greater of actual and volumetric weight, with export paperwork checked before departure.", method: "Air", scope: "international", minDays: 4, maxDays: 9, maxWeightKg: "1000", maxLengthCm: 300, volumetricDivisor: 6000, limitations: "From 30 kg to 1,000 kg per shipment and 300 cm on the longest side." },
  { slug: "sea-freight", name: "Sea Freight", icon: "ship", summary: "Full and shared containers for planned volumes.", description: "Port-to-port or door-to-door ocean transport for goods that can be planned ahead. Sailings and prices are confirmed in a written quote.", method: "Sea", scope: "international", minDays: 25, maxDays: 45, maxWeightKg: "20000", maxLengthCm: 1200, volumetricDivisor: 1000, quoteOnly: true, limitations: "Minimum one cubic metre. Dangerous goods need prior approval." },
  { slug: "pickup-and-delivery", name: "Package Pickup", icon: "package", summary: "Collection from your door in a three-hour window.", description: "Pick a date and a window while booking. The courier scans the package in front of you, and that scan is the first entry on your tracking record.", method: "Road", scope: "addon", minDays: null, maxDays: null, maxWeightKg: "70", maxLengthCm: 180, volumetricDivisor: 5000, limitations: "Available in every origin country listed on the coverage page. Heavier freight needs a tail-lift booking." },
  { slug: "business-shipping", name: "Business Shipping", icon: "briefcase", summary: "Invoiced billing and recurring collections.", description: "For teams that ship every week. Approved accounts book now and pay by invoice, with one place to manage every shipment.", method: "All methods", scope: "business", minDays: null, maxDays: null, maxWeightKg: "20000", maxLengthCm: 1200, volumetricDivisor: 5000, quoteOnly: true, limitations: "Subject to account approval." },
  { slug: "ecommerce-fulfilment", name: "E-commerce Fulfilment", icon: "cart", summary: "Storage, packing and dispatch for online shops.", description: "We hold your stock, pack each order and hand it to the right shipping service. Setup and pricing are agreed in a quote.", method: "All methods", scope: "business", minDays: null, maxDays: null, maxWeightKg: "20000", maxLengthCm: 1200, volumetricDivisor: 5000, quoteOnly: true, limitations: "Subject to a stock and volume review." },
];

export const FAQS: [string, string, string, boolean][] = [
  ["Shipping", "How do I ship a package to another country?", "Enter your route and package details in the shipping calculator, choose a service, then add the sender and recipient. Once payment is verified we issue a tracking number and confirm your pickup or drop-off.", true],
  ["Shipping", "How long does international delivery take?", "Each service shows its own estimated range in business days before you book. The range is an estimate, because customs inspections, weather and flight changes can add time.", true],
  ["Shipping", "Can I drop my package off instead of booking a pickup?", "Yes. During booking, choose drop-off to see the locations available in your origin country.", false],
  ["Shipping", "How should I pack my package?", "Use a rigid box, leave no empty space inside, and seal every seam with strong tape. Fragile items need at least five centimetres of cushioning on each side.", false],
  ["Prices", "How is the shipping price calculated?", "We compare the actual weight with the volumetric weight (length × width × height ÷ the service divisor) and charge the greater of the two. Fuel and any options you choose are listed on separate lines.", true],
  ["Prices", "Is the calculator price final?", "It is an estimate based on the details you enter. The price is confirmed when you complete the booking. It can change if the measured weight or size differs from what was declared.", false],
  ["Customs", "Who pays customs duties and taxes?", "The recipient pays by default. The sender can choose to pay instead while booking. The final amount is set by the destination customs authority.", true],
  ["Customs", "Why is my package being held by customs?", "Usually because a document, value or description needs checking. Your tracking page shows what is needed. If you are unsure, contact support with your tracking number.", false],
  ["Restrictions", "What am I not allowed to send?", "Explosives, flammable liquids, weapons, illegal drugs, cash and live animals are never accepted. Some goods are allowed only in certain countries. See the restricted items page for the full list.", true],
  ["Tracking", "How do I track a package?", "Enter the tracking number on the Track Shipment page. You do not need an account. Tracking numbers start with PTL and have 13 characters.", true],
  ["Tracking", "Why is the map not moving?", "The map shows the last place the package was scanned, not a live GPS position. It updates at the next facility scan.", false],
  ["Tracking", "Why are some details hidden on the tracking page?", "Anyone with a tracking number can open the page, so names and contact details are masked. Senders and recipients can confirm who they are to see the full record.", false],
  ["Delivery", "What happens if nobody is home?", "The courier records the attempt and the tracking page lets the recipient ask for another date. After repeated attempts the package may be held for collection or returned.", true],
  ["Payments", "Why is there a payment on my tracking page?", "A charge such as import duty, tax or storage has been added to the shipment. The page lists each item. Delivery continues once the payment is verified.", true],
  ["Payments", "Which payment methods do you accept?", "Checkout shows the methods currently available: bank transfer, debit or credit card, and cryptocurrency through a licensed processor.", false],
  ["Payments", "How long does a bank transfer take to verify?", "Our finance team matches each transfer to its invoice number after the money arrives. Use the invoice number as the transfer reference so it can be matched quickly.", false],
];

export const PAGES = [
  {
    slug: "shipping-policy",
    title: "Shipping policy",
    summary: "How we accept, carry and deliver packages, and what we need from you.",
    body: `## Booking and acceptance
A shipment is confirmed when payment is verified or when it is booked on an approved business account. We issue the tracking number at that point.
We can refuse or return a package that is unsafe, badly packed, wrongly described or on the prohibited list.

## Packaging
- Use a rigid outer box that suits the weight.
- Cushion fragile contents on every side.
- Remove old labels and barcodes.
- Attach the label we provide to the largest flat side.

## Weight and dimensions
We measure packages at the origin facility. If the measured weight or size is higher than declared, the difference is added as a separate charge and shown on the tracking page.

## Delivery estimates
Delivery ranges are estimates in business days, counted from pickup or drop-off. They are not guarantees. Customs checks, weather, security reviews and incorrect addresses can add time.

## Delivery and failed attempts
We record who received the package. If delivery fails, the recipient can ask for another date. Packages that cannot be delivered may be held for collection or returned to the sender, and return costs may apply.

## Loss and damage
Report damage or missing contents within seven days of delivery through the Support Center. Include photos of the packaging and contents. Cover depends on the options chosen at booking.

## Cancellations
You can ask to cancel before the package leaves the origin facility. Services already performed, such as a completed pickup, may be deducted from the refund.`,
  },
  {
    slug: "terms",
    title: "Terms and conditions",
    summary: "The agreement between you and us when you use this service.",
    body: `## Using the service
You must give accurate information about yourself, the recipient and the contents of each package. You are responsible for activity on your account.

## Your responsibilities as a sender
- Describe the contents and value truthfully.
- Make sure the goods are legal in the origin, transit and destination countries.
- Pack the goods so they can travel safely.
- Provide documents that customs asks for.

## Prices and payment
Prices come from the rates in force when you book. The booking price is stored with your shipment and does not change if rates are updated later. Extra charges can apply for measured weight differences, customs, storage, redelivery or return.
A payment counts as received only after our payment provider or finance team has verified it.

## Third-party carriers
Some legs may be carried by partner carriers. Their operating rules also apply to that part of the journey.

## Liability
Our liability for loss, damage or delay is limited by the applicable transport conventions and by the cover chosen at booking. We are not liable for indirect losses or for delays caused by customs or other events outside our control.

## Changes
We may update these terms. The version published when you book applies to that shipment.`,
  },
  {
    slug: "privacy",
    title: "Privacy policy",
    summary: "What we collect, why we need it and how you control it.",
    body: `## What we collect
- Account details: name, email, phone and country.
- Shipment details: sender and recipient names, addresses, contact details and package contents.
- Payment records: amount, method, status and provider reference. We never store card numbers or security codes.
- Technical records needed for security, such as sign-in sessions.
- Account abuse prevention: Cloudflare Turnstile processes verification signals, such as IP address and browser information, when someone creates an account.

## Why we use it
We use this information to carry and deliver packages, complete customs formalities, take payments, answer questions and prevent fraud.

## Who receives it
Couriers see only the shipments assigned to them. Partner carriers, customs authorities and payment providers receive what they need for their part of the service. Cloudflare processes technical signals to assess automated account creation. See its privacy policy at https://www.cloudflare.com/privacypolicy/. We do not sell personal information.

## Public tracking
Tracking pages hide full names, addresses, phone numbers and emails until the sender or recipient confirms who they are. Senders choose whether to share their contact details with the recipient.

## How long we keep it
Shipment and payment records are kept for as long as transport, customs and tax rules require. Other information is removed when it is no longer needed.

## Your choices
You can update your profile and notification preferences in your dashboard. To ask for a copy or deletion of your information, contact support.`,
  },
  {
    slug: "restricted-items",
    title: "Restricted and prohibited items",
    summary: "Check this list before you pack. Prohibited goods are stopped and may be reported to the authorities.",
    body: `## Never accepted
- Explosives, fireworks, ammunition and weapons, including replicas
- Flammable liquids, gases and aerosols
- Toxic, infectious, corrosive or radioactive material
- Illegal drugs and drug equipment
- Cash, bank cards and bearer documents
- Live animals and human remains
- Counterfeit goods and stolen property
- Ivory and products from protected species

## Accepted with conditions
- Lithium batteries: only when installed in equipment, and never loose or damaged
- Perfume and cosmetics: small quantities, subject to air safety limits
- Medicines: with a prescription or import permit
- Food: commercially sealed and non-perishable only
- Alcohol and tobacco: business shipments with the right licences
- Artworks and antiques: export permits may be needed

## Country restrictions
Each country keeps its own list of restricted imports. The service coverage page shows notes for countries where we have them. The sender is responsible for checking the import rules at the destination.

## Dangerous goods
Goods classified as dangerous under air or sea transport rules need written approval before booking. Contact support with the safety data sheet.

## What happens if a package contains a prohibited item
We stop the shipment and contact the sender. Depending on the item, it may be returned, destroyed or handed to the authorities. Costs are charged to the sender.`,
  },
  {
    slug: "customs",
    title: "Customs, duties and taxes",
    summary: "What happens at the border and who is responsible for each cost.",
    body: `## How customs clearance works
- We send your description, value and documents to the export authority.
- The package travels to the destination country.
- The import authority reviews the declaration and decides on duties and taxes.
- Once any amount due is paid, the package is released for delivery.

## Duties and taxes
Import duty depends on the type of goods, their value and where they were made. Import VAT or sales tax is usually calculated on the value of the goods plus shipping and duty. Many countries set a value below which duty does not apply.

## Estimates and final amounts
Our calculator uses the rules configured for each destination to show an estimate. Only the customs authority sets the final amount. If it differs, you pay the assessed amount.

## Who pays
The recipient pays by default. When booking, the sender can choose to cover duties and taxes. The tracking page shows every charge as a separate line with the reason.

## Your documents
Describe goods precisely: “cotton shirts, 4 pieces” instead of “clothes”. Declare the real value, even for gifts. Under-declared values can lead to fines, delays or seizure.

## If customs asks for more information
Your tracking page changes to “Customs hold” and explains what is needed. Reply quickly, because storage charges may apply after the free period.`,
  },
  {
    slug: "cookies",
    title: "Cookie policy",
    summary: "The few cookies this site needs to work.",
    body: `## Essential cookies
- Session cookie: keeps you signed in for up to seven days.
- Tracking access cookie: remembers for one day that you confirmed who you are for one shipment.

## What we do not use
We do not set advertising or cross-site tracking cookies.

## Managing cookies
You can delete cookies in your browser at any time. You will be signed out, and may need to confirm who you are again on tracking pages.`,
  },
];

export const ARTICLES = [
  { slug: "prepare-your-package", type: "help", category: "Sending", title: "Prepare a package for international travel", summary: "Boxes, cushioning, labels and the measurements we need.", body: `Most damage happens when contents move inside the box. Ten minutes of careful packing prevents it.

## Choose the box
Use a new rigid box that is slightly larger than the contents. Reused boxes lose much of their strength.

## Protect the contents
- Wrap items one by one.
- Leave five centimetres of cushioning on each side.
- Shake the box gently. If anything moves, add more filling.

## Measure after sealing
Measure length, width and height at the widest points, then weigh the sealed package. These figures decide the price.` },
  { slug: "read-your-tracking-page", type: "help", category: "Tracking", title: "Read your tracking page", summary: "What each part of the tracking record means.", body: `The tracking page shows confirmed scans only. A gap between scans usually means the package is travelling between facilities.

## The timeline
Filled points are confirmed. The orange point is the current stage. Hollow points are the stages still ahead on this route.

## The map
The map marks the last confirmed scan. It is not a live GPS position.

## Masked details
Choose “Confirm who you are” and enter the sender or recipient email or postcode to see full details.` },
  { slug: "pay-an-outstanding-charge", type: "help", category: "Payments", title: "Pay an outstanding charge", summary: "Settle duties, taxes or storage so delivery can continue.", body: `When a charge is due, the tracking page shows the reason, each item and the amount left to pay.

## Pay by card or cryptocurrency
You continue to the payment provider's secure page. The invoice updates after the provider confirms the payment.

## Pay by bank transfer
Use the invoice number as the transfer reference, then tell us you have sent it. Finance verifies the transfer once it arrives.

## After payment
You get a receipt, and the shipment returns to its previous stage.` },
  { slug: "change-a-delivery", type: "help", category: "Delivery", title: "Change a delivery date or instructions", summary: "Ask for another day or tell the courier where to go.", body: `Open the tracking page and confirm who you are. If the shipment has not gone out for delivery yet, you can send new instructions or ask for another date.

Requests go to our operations team. The tracking page changes when a new date is confirmed.` },
  { slug: "open-a-business-account", type: "help", category: "Business", title: "Open a business account", summary: "Invoiced billing for teams that ship regularly.", body: `Create an account with your business name, then send us a request from the business shipping page. Tell us roughly how much you ship and where.

After approval you can confirm bookings straight away and pay by invoice.` },
  { slug: "volumetric-weight-explained", type: "journal", category: "Guides", title: "Volumetric weight, explained with a pillow", summary: "Why a light package can cost more than a heavy one.", body: `A pillow weighs almost nothing, yet it fills the space of several books. Aircraft run out of space before they run out of lift, so carriers price for both.

## The formula
Multiply length, width and height in centimetres and divide by the service divisor. With a divisor of 5,000, a box of 50 × 40 × 40 cm has a volumetric weight of 16 kg.

## What you can do
Use the smallest box that still protects the contents. Taking ten centimetres off the height of that box brings it down to 12 kg.` },
];

export const TEMPLATES: [string, string, string, string][] = [
  ["email_verification", "Email verification", "Confirm your email address", "Hello {{name}},\n\nConfirm this email address to receive shipment updates. The link works for 48 hours."],
  ["password_reset", "Password reset", "Reset your password", "Hello {{name}},\n\nUse this secure link to choose a new password. It works for one hour. If you did not ask for it, you can ignore this message."],
  ["welcome", "Welcome", "Welcome to your shipping account", "Hello {{name}},\n\nYour email address is confirmed and your account is ready. Sign in to book shipments and follow deliveries."],
  ["login_alert", "Sign-in alert", "A sign-in was made to your account", "Hello {{name}},\n\nA successful sign-in was made from IP address {{ip}}. If this was not you, reset your password immediately."],
  ["booking_confirmed", "Booking confirmed", "Booking confirmed: {{tracking}}", "Your shipment to {{destination}} is confirmed. Your tracking number is {{tracking}}."],
  ["picked_up", "Package picked up", "We have your package: {{tracking}}", "The package for {{recipient}} has been collected and is on its way to our facility."],
  ["dispatched", "Shipment dispatched", "Your shipment has left the origin country: {{tracking}}", "The package for {{recipient}} has left the origin country."],
  ["in_transit", "Shipment in transit", "Your shipment is in transit: {{tracking}}", "The package for {{recipient}} is travelling to the destination country."],
  ["customs_required", "Customs update", "Customs update: {{tracking}}", "{{status}}. {{note}}"],
  ["payment_required", "Payment required", "Payment needed to continue: {{tracking}}", "{{reason}}: {{amount}} is due. Delivery continues once the payment is verified."],
  ["payment_received", "Payment received", "Payment received: {{payment}}", "We verified your payment of {{amount}} for shipment {{tracking}}."],
  ["payment_approved", "Manual payment approved", "Payment verified: {{payment}}", "We verified your manual payment of {{amount}} for shipment {{tracking}}. Thank you."],
  ["payment_declined", "Manual payment declined", "Payment needs attention: {{payment}}", "We could not verify your manual payment of {{amount}} for shipment {{tracking}}. Reason: {{reason}}. Contact support if you need help."],
  ["out_for_delivery", "Out for delivery", "Out for delivery today: {{tracking}}", "A courier is on the way to {{recipient}} in {{destination}}."],
  ["delivery_attempted", "Delivery attempted", "We could not deliver your package: {{tracking}}", "{{note}} Open the tracking page to ask for another date."],
  ["delivered", "Delivered", "Delivered: {{tracking}}", "The package for {{recipient}} has been delivered."],
  ["status_update", "Other status changes", "{{status}}: {{tracking}}", "{{note}}"],
];
