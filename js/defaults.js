/* Fox Motor Spares — company defaults and the starting price list.
   All of these can be changed in the app (Settings, Price list). */
'use strict';

const DEFAULT_SETTINGS = {
  companyName: 'Fox Motor Spares',
  address: '17045 Calton Road, Granite Side, Harare',
  phone1: '0773776238',
  phone2: '',
  email: '',
  website: '',
  regNo: '',
  tin: '',
  vatNo: '',
  logoDataUrl: '',
  bankDetails: '',
  currency: 'USD',
  vatEnabled: false,
  vatRate: 15,
  prefixQuotation: 'QT',
  prefixInvoice: 'INV',
  prefixJobsheet: 'JS',
  prefixReceipt: 'RCT',
  quoteValidDays: 14,
  invoiceDueDays: 7,
  termsQuotation:
    '1. This quotation is valid until the date shown above; prices may change after that date due to currency or supplier changes.\n' +
    '2. A deposit may be requested before parts are ordered or work begins, as agreed.\n' +
    '3. Engines, gearboxes and other used parts are sold as inspected/tested where stated. Any warranty is only as agreed in writing at the point of sale.\n' +
    '4. This quotation covers only the parts and work described. Extra parts or work found necessary once the job is open will be quoted separately.\n' +
    '5. Please confirm the vehicle make, model, year and engine/gearbox code before parts are ordered.\n' +
    '6. Delivery and completion dates are estimates and may change due to parts availability.',
  termsInvoice:
    '1. Payment is due by the date shown above.\n' +
    '2. Please use the invoice number as your payment reference.\n' +
    '3. Parts and spares supplied remain the property of Fox Motor Spares until paid in full.\n' +
    '4. Warranty on parts, where given, is as agreed at the time of sale and does not cover fitting or damage caused by a third party.',
  termsJobsheet:
    'Parts and labour listed are based on the job as inspected and may change once work begins or the engine/gearbox is stripped down.',
  footerNote: 'Thank you for choosing Fox Motor Spares.',
  lastBackupAt: null,
  lastChangeAt: null
};

const CURRENCIES = { USD: 'US$', ZiG: 'ZiG', ZAR: 'R' };

const UNITS = ['each', 'set', 'pair', 'litre', 'kg', 'hr', 'day', 'job', 'km', 'trip', 'unit', 'box'];

const SECTIONS = ['Engines', 'Gearboxes & transmissions', 'Engine parts & gaskets', 'Clutch & drivetrain',
  'Brakes', 'Suspension & steering', 'Electrical', 'Cooling system', 'Fluids & filters',
  'Body & panel', 'Labour', 'Diagnostics', 'Towing & transport', 'Sundries'];

/* Starting price list. SAMPLE RATES ONLY (USD): set your own prices in Price list. */
const DEFAULT_RATES = [
  ['Engines', 'Reconditioned petrol engine, 1300cc–1600cc', 'each', 850],
  ['Engines', 'Reconditioned diesel engine, 2000cc–2500cc', 'each', 1250],
  ['Engines', 'Used / second-hand engine (tested)', 'each', 650],
  ['Engines', 'Engine reconditioning / overhaul (customer unit)', 'job', 450],
  ['Gearboxes & transmissions', 'Reconditioned manual gearbox', 'each', 450],
  ['Gearboxes & transmissions', 'Reconditioned automatic transmission', 'each', 750],
  ['Gearboxes & transmissions', 'Used gearbox (tested)', 'each', 320],
  ['Engine parts & gaskets', 'Full engine gasket set', 'set', 45],
  ['Engine parts & gaskets', 'Timing belt / chain kit', 'set', 65],
  ['Engine parts & gaskets', 'Cylinder head (reconditioned)', 'each', 180],
  ['Clutch & drivetrain', 'Clutch kit (plate, cover, bearing)', 'set', 120],
  ['Clutch & drivetrain', 'Propshaft / drive shaft, each', 'each', 95],
  ['Brakes', 'Brake pads, front (set)', 'set', 35],
  ['Brakes', 'Brake disc, each', 'each', 40],
  ['Suspension & steering', 'Shock absorber, each', 'each', 55],
  ['Suspension & steering', 'Steering rack (reconditioned)', 'each', 140],
  ['Electrical', 'Starter motor, reconditioned', 'each', 90],
  ['Electrical', 'Alternator, reconditioned', 'each', 85],
  ['Electrical', 'Battery, 12V', 'each', 70],
  ['Cooling system', 'Radiator, each', 'each', 80],
  ['Cooling system', 'Water pump', 'each', 30],
  ['Fluids & filters', 'Engine oil, 5 litres', 'set', 25],
  ['Fluids & filters', 'Oil filter', 'each', 8],
  ['Fluids & filters', 'Gearbox / transmission oil, per litre', 'litre', 6],
  ['Labour', 'Engine supply & fitting', 'job', 150],
  ['Labour', 'Gearbox supply & fitting', 'job', 120],
  ['Labour', 'General mechanical labour', 'hr', 15],
  ['Diagnostics', 'Computerised diagnostic check', 'job', 25],
  ['Towing & transport', 'Towing within Harare', 'job', 40],
  ['Towing & transport', 'Delivery of spares', 'trip', 20],
  ['Sundries', 'Shop supplies / consumables', 'job', 10]
];
