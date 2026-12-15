'use strict';
/**
 * Product range and suppliers of the test supermarket. Brands, suppliers and people are fictional.
 *
 * Department options: margin (gross, share of price), shelf (days; 0 = no expiry date),
 * alert (expiry alert days), maxQty (most a normal shopper takes).
 * Product line: name | unit | price LKR | brand | popularity 1-100 | options
 *   options: s=<shelf days> q=<max qty> t=<season/behaviour tag> hp (sold on installments)
 */
const DEPARTMENTS = {
  'Rice & Grains': { margin: 0.11, shelf: 270, alert: 30, maxQty: 2, subs: {
    Rice: `Nadu Rice 5kg|pack|1280|GoldenPaddy|70|t=rice
Samba Rice 5kg|pack|1450|GoldenPaddy|62|t=rice
Keeri Samba 5kg|pack|1790|GoldenPaddy|48|t=rice
Red Raw Rice 5kg|pack|1260|GoldenPaddy|40|t=rice
White Raw Rice 1kg|pack|275|GoldenPaddy|45|t=rice
Basmati Rice 1kg|pack|890|Royal Harvest|28|t=rice
Red Rice 1kg|pack|285|Royal Harvest|30|t=rice`,
    'Flour & Pulses': `Wheat Flour 1kg|pack|240|MillHouse|46|
Rice Flour 1kg|pack|310|MillHouse|24|t=avurudu
Kurakkan Flour 400g|pack|330|MillHouse|12|
Red Lentils 500g|pack|190|MillHouse|72|
Chickpeas 500g|pack|310|MillHouse|26|
Green Gram 500g|pack|420|MillHouse|30|t=avurudu
Cowpea 500g|pack|390|MillHouse|14|
Semolina 500g|pack|180|MillHouse|12|`,
    'Breakfast Cereals': `Corn Flakes 300g|box|980|MorningBowl|16|
Rolled Oats 500g|pack|890|MorningBowl|18|
Chocolate Cereal 250g|box|1150|MorningBowl|9|`,
  } },
  'Fresh Vegetables': { margin: 0.26, shelf: 5, alert: 1, maxQty: 2, subs: {
    'Leafy & Salad': `Gotukola Bunch|bunch|80|Upcountry Fresh|42|s=2
Mukunuwenna Bunch|bunch|80|Upcountry Fresh|36|s=2
Lettuce 200g|pack|260|Upcountry Fresh|18|s=4
Cabbage 500g|pack|190|Upcountry Fresh|34|s=7
Leeks 250g|pack|160|Upcountry Fresh|30|
Tomato 500g|pack|280|Upcountry Fresh|74|
Cucumber 500g|pack|150|Upcountry Fresh|28|
Capsicum 250g|pack|210|Upcountry Fresh|24|`,
    'Roots & Cooking Veg': `Carrot 500g|pack|270|Upcountry Fresh|66|s=8
Potato 1kg|pack|340|Upcountry Fresh|68|s=20
Big Onion 1kg|pack|320|Upcountry Fresh|80|s=25
Red Onion 500g|pack|290|Upcountry Fresh|48|s=20
Garlic 250g|pack|240|Upcountry Fresh|44|s=45
Ginger 100g|pack|190|Upcountry Fresh|30|s=20
Green Chilli 100g|pack|110|Upcountry Fresh|62|
Green Beans 250g|pack|170|Upcountry Fresh|46|
Brinjal 500g|pack|200|Upcountry Fresh|34|
Pumpkin 500g|pack|130|Upcountry Fresh|28|s=12
Beetroot 500g|pack|200|Upcountry Fresh|26|s=9
Okra 250g|pack|140|Upcountry Fresh|26|s=4
Coconut|each|165|Upcountry Fresh|88|s=20 q=4`,
  } },
  'Fresh Fruits': { margin: 0.27, shelf: 6, alert: 1, maxQty: 2, subs: {
    Local: `Ambul Banana 1kg|pack|260|Orchard Lane|64|s=4
Papaya 1kg|each|290|Orchard Lane|38|s=5
Pineapple|each|380|Orchard Lane|22|s=6
Mango 1kg|pack|540|Orchard Lane|28|s=6 t=mango
Watermelon 2kg|each|420|Orchard Lane|26|s=9 t=heat
Avocado 500g|pack|310|Orchard Lane|20|s=5
King Coconut|each|150|Orchard Lane|34|s=7 q=4 t=heat`,
    Imported: `Red Apple (4 pack)|pack|720|Orchard Lane|34|s=18
Orange (4 pack)|pack|690|Orchard Lane|26|s=18
Grapes 500g|pack|980|Orchard Lane|16|s=8 t=festive`,
  } },
  'Meat, Fish & Eggs': { margin: 0.19, shelf: 4, alert: 1, maxQty: 2, subs: {
    'Chicken & Meat': `Whole Chicken 1kg|pack|1290|FarmGate|46|t=meat
Chicken Drumsticks 500g|pack|780|FarmGate|32|t=meat
Chicken Breast 500g|pack|1050|FarmGate|26|t=meat
Chicken Sausages 500g|pack|950|FarmGate|36|s=40 t=meat
Chicken Meatballs 250g|pack|560|FarmGate|20|s=60 t=meat
Beef 500g|pack|1480|FarmGate|12|t=meat`,
    'Fish & Seafood': `Yellowfin Tuna 500g|pack|1350|HarbourCatch|28|s=2 t=meat
Seer Fish 500g|pack|1980|HarbourCatch|12|s=2 t=meat
Sprats 250g|pack|390|HarbourCatch|24|s=120 t=meat
Prawns 500g|pack|1650|HarbourCatch|11|s=2 t=meat
Dried Katta 200g|pack|690|HarbourCatch|14|s=150 t=meat`,
    Eggs: `Brown Eggs (10)|tray|520|FarmGate|84|s=18
White Eggs (10)|tray|480|FarmGate|44|s=18`,
  } },
  'Dairy & Chilled': { margin: 0.13, shelf: 14, alert: 3, maxQty: 3, subs: {
    Milk: `Full Cream Milk Powder 400g|pack|1190|Highland Meadow|78|s=300 q=2 t=milkpowder
Full Cream Milk Powder 1kg|pack|2890|Highland Meadow|24|s=300 q=1 t=milkpowder
Non-Fat Milk Powder 400g|pack|1320|Highland Meadow|14|s=300 q=1 t=milkpowder
Fresh Milk 1L|bottle|540|MeadowPure|52|s=7
UHT Milk 1L|pack|620|MeadowPure|24|s=150
Chocolate Milk 180ml|pack|150|MeadowPure|44|s=120 q=6 t=school
Vanilla Milk 180ml|pack|150|MeadowPure|30|s=120 q=6 t=school`,
    'Yoghurt & Curd': `Set Yoghurt 80g|cup|80|MeadowPure|74|s=16 q=6
Fruit Yoghurt 80g|cup|105|MeadowPure|34|s=16 q=6
Drinking Yoghurt 200ml|bottle|180|MeadowPure|40|s=20 q=4 t=heat
Buffalo Curd 900ml|pot|690|MeadowPure|26|s=8 t=avurudu
Protein Yoghurt Drink 250ml|bottle|420|FitSip|46|s=25 q=3 t=launch`,
    'Butter & Cheese': `Salted Butter 200g|pack|980|Highland Meadow|36|s=120
Margarine 250g|tub|460|SpreadWell|46|s=150
Cheddar Cheese 200g|pack|1290|Highland Meadow|18|s=90
Cheese Wedges (8)|box|760|Highland Meadow|26|s=120 t=school
Cream Cheese 150g|tub|980|Highland Meadow|6|s=45`,
  } },
  Bakery: { margin: 0.24, shelf: 3, alert: 1, maxQty: 2, subs: {
    Bread: `Sandwich Bread 450g|loaf|230|OvenRise|88|
Wholemeal Bread 450g|loaf|320|OvenRise|30|
Roast Paan|loaf|150|OvenRise|46|s=1
Burger Buns (4)|pack|260|OvenRise|22|`,
    'Cakes & Buns': `Fish Bun|each|110|OvenRise|42|s=1 q=5
Tea Bun|each|70|OvenRise|40|s=2 q=5
Butter Cake 500g|each|780|OvenRise|18|s=7 t=festive
Chocolate Cake 1kg|each|2650|OvenRise|7|s=4 q=1 t=festive
Christmas Cake 500g|box|1890|OvenRise|5|s=90 t=xmas`,
  } },
  Beverages: { margin: 0.17, shelf: 270, alert: 30, maxQty: 3, subs: {
    'Tea & Coffee': `Ceylon Black Tea 400g|pack|940|HillCrest|58|s=500 q=1
Ceylon Black Tea 200g|pack|490|HillCrest|46|s=500
Green Tea Bags (25)|box|540|HillCrest|14|s=500
Instant Coffee 100g|jar|1180|Roastery Nine|20|s=500 q=1
Ground Coffee 200g|pack|780|Roastery Nine|18|s=300
Malted Food Drink 400g|pack|990|StrongStart|44|s=360 q=1 t=school`,
    'Soft Drinks & Water': `Drinking Water 1.5L|bottle|110|ClearSpring|68|q=6 t=heat
Drinking Water 500ml|bottle|60|ClearSpring|58|q=6 t=heat
Drinking Water 5L|bottle|320|ClearSpring|26|q=2 t=heat
Cola 1.5L|bottle|420|FizzCo|50|t=party
Cola 400ml|bottle|160|FizzCo|44|t=heat
Orange Soda 1.5L|bottle|400|FizzCo|26|t=party
Cream Soda 1.5L|bottle|400|FizzCo|28|t=party
Ginger Beer 400ml|bottle|180|OldIsland|30|t=heat
Berry Soda 1.5L|bottle|390|OldIsland|34|t=decline
Energy Drink 250ml|can|390|VoltUp|22|`,
    'Juices & Cordials': `Mixed Fruit Nectar 1L|pack|690|SunGrove|22|t=heat
Mango Nectar 1L|pack|650|SunGrove|24|t=heat
Orange Juice 1L|pack|890|SunGrove|14|
Faluda Syrup 750ml|bottle|620|SunGrove|10|t=ramadan
Rose Cordial 750ml|bottle|580|SunGrove|9|t=ramadan`,
  } },
  'Snacks & Confectionery': { margin: 0.2, shelf: 180, alert: 21, maxQty: 3, subs: {
    Biscuits: `Cream Crackers 490g|pack|540|CrispIsle|62|t=snack
Marie Biscuits 400g|pack|420|CrispIsle|50|t=snack
Chocolate Cream Biscuits 200g|pack|280|CrispIsle|54|t=snack
Ginger Biscuits 180g|pack|230|CrispIsle|34|t=snack
Milk Shortcake 200g|pack|260|CrispIsle|30|t=snack
Assorted Biscuits Tin 750g|tin|2250|CrispIsle|6|t=xmas`,
    'Chips & Nuts': `Potato Chips 100g|pack|390|CrunchCo|46|t=snack
Cassava Chips 100g|pack|240|CrunchCo|38|t=snack
Murukku 200g|pack|260|CrunchCo|40|t=snack
Roasted Cashew 100g|pack|790|CrunchCo|14|t=festive
Salted Peanuts 100g|pack|190|CrunchCo|30|t=snack`,
    Chocolates: `Milk Chocolate Bar 100g|bar|520|CocoaNest|42|t=valentine
Dark Chocolate Bar 100g|bar|620|CocoaNest|14|t=valentine
Chocolate Wafer 30g|bar|90|CocoaNest|60|q=5 t=snack
Chocolate Gift Box 250g|box|2400|CocoaNest|5|t=valentine
Toffee Pack 200g|pack|330|CocoaNest|22|t=festive
Chewing Gum|pack|60|CocoaNest|34|q=4`,
    'Traditional Sweets': `Kokis 250g|pack|420|Amma's Kitchen|9|s=45 t=avurudu
Kavum (10)|pack|560|Amma's Kitchen|9|s=12 t=avurudu
Aluwa 250g|pack|480|Amma's Kitchen|6|s=30 t=avurudu
Kithul Jaggery 500g|pack|890|Amma's Kitchen|14|t=avurudu
Kithul Treacle 750ml|bottle|1250|Amma's Kitchen|12|t=avurudu
Pitted Dates 500g|pack|980|Amma's Kitchen|10|t=ramadan`,
  } },
  'Cooking Essentials': { margin: 0.14, shelf: 365, alert: 30, maxQty: 2, subs: {
    'Oils & Coconut': `Coconut Oil 1L|bottle|890|IslandPress|66|t=oil
Coconut Oil 375ml|bottle|380|IslandPress|30|t=oil
Sunflower Oil 1L|bottle|1150|IslandPress|20|
Coconut Milk 400ml|tin|390|IslandPress|40|t=avurudu
Coconut Milk Powder 300g|pack|690|IslandPress|46|`,
    'Spices': `Chilli Powder 250g|pack|480|SpiceTrail|52|
Curry Powder 250g|pack|450|SpiceTrail|50|
Roasted Curry Powder 250g|pack|470|SpiceTrail|34|
Turmeric Powder 100g|pack|320|SpiceTrail|40|
Black Pepper 100g|pack|390|SpiceTrail|30|
Cinnamon Sticks 50g|pack|350|SpiceTrail|18|
Cardamom 25g|pack|490|SpiceTrail|10|
Mustard Seeds 100g|pack|150|SpiceTrail|18|
Goraka 100g|pack|180|SpiceTrail|14|`,
    'Sugar, Salt & Sauces': `White Sugar 1kg|pack|245|MillHouse|90|
Brown Sugar 1kg|pack|340|MillHouse|30|
Iodised Salt 400g|pack|110|MillHouse|48|
Tomato Sauce 400g|bottle|490|TableMate|34|
Chilli Sauce 400g|bottle|490|TableMate|32|
Soy Sauce 340ml|bottle|370|TableMate|22|
Mayonnaise 250g|jar|690|TableMate|14|
Strawberry Jam 450g|jar|690|TableMate|24|
Bees Honey 350ml|bottle|1480|TableMate|8|
Chicken Stock Cubes (12)|box|290|TableMate|36|`,
    'Noodles, Pasta & Canned': `Instant Noodles 74g|pack|140|QuickBowl|82|q=6 t=school
Rice Noodles 400g|pack|390|QuickBowl|26|
Spaghetti 400g|pack|490|QuickBowl|22|
Soya Meat 90g|pack|160|QuickBowl|62|q=4
Canned Mackerel 425g|tin|780|HarbourCatch|48|s=700
Canned Tuna 185g|tin|690|HarbourCatch|22|s=700
Baked Beans 415g|tin|490|TableMate|12|s=700`,
  } },
  'Frozen & Ice Cream': { margin: 0.2, shelf: 180, alert: 21, maxQty: 2, subs: {
    'Ice Cream': `Vanilla Ice Cream 1L|tub|890|ArcticJoy|34|q=1 t=heat
Chocolate Ice Cream 1L|tub|950|ArcticJoy|26|q=1 t=heat
Ice Cream Cone|each|160|ArcticJoy|42|q=4 t=heat
Ice Cream Cup 80ml|cup|100|ArcticJoy|36|q=5 t=heat`,
    'Frozen Food': `Frozen Parata (10)|pack|690|ArcticJoy|24|
French Fries 1kg|pack|1290|ArcticJoy|14|
Frozen Mixed Vegetables 500g|pack|640|ArcticJoy|10|
Fish Fingers 300g|pack|990|ArcticJoy|12|t=meat`,
  } },
  'Baby Care': { margin: 0.13, shelf: 0, alert: 30, maxQty: 1, subs: {
    'Diapers & Wipes': `Baby Diapers M (42)|pack|2890|TinySteps|22|t=baby
Baby Diapers L (36)|pack|2890|TinySteps|20|t=baby
Baby Wipes (80)|pack|590|TinySteps|24|t=baby q=2`,
    'Baby Food & Bath': `Infant Formula 400g|tin|2350|TinySteps|18|s=360 t=baby
Baby Cereal 250g|box|780|TinySteps|18|s=240 t=baby
Baby Soap 75g|bar|190|TinySteps|22|t=baby q=3
Baby Shampoo 100ml|bottle|480|TinySteps|12|t=baby`,
  } },
  'Personal Care': { margin: 0.2, shelf: 0, alert: 0, maxQty: 2, subs: {
    'Soap & Body': `Herbal Soap 100g|bar|160|PureGlow|66|q=4
Beauty Soap 100g|bar|180|PureGlow|50|q=4
Body Wash 250ml|bottle|1150|PureGlow|10|
Hand Wash 250ml|bottle|590|PureGlow|22|
Body Lotion 200ml|bottle|980|PureGlow|14|
Deodorant Spray 150ml|can|1150|PureGlow|14|
Face Wash 100ml|tube|890|PureGlow|18|`,
    'Hair & Oral': `Shampoo 180ml|bottle|690|SilkRoot|32|
Shampoo Sachet 6ml|sachet|15|SilkRoot|40|q=10
Hair Oil 200ml|bottle|540|SilkRoot|20|
Toothpaste 120g|tube|320|BrightBite|52|
Toothbrush|each|190|BrightBite|32|
Mouthwash 250ml|bottle|890|BrightBite|6|`,
    'Health & Hygiene': `Sanitary Napkins (10)|pack|390|FreshDay|34|
Razor (2 pack)|pack|350|FreshDay|16|
Antiseptic Liquid 250ml|bottle|690|FreshDay|12|
Adhesive Bandages (20)|box|250|FreshDay|9|
Vitamin C Tablets (20)|tube|780|FreshDay|12|s=400`,
  } },
  Household: { margin: 0.18, shelf: 0, alert: 0, maxQty: 2, subs: {
    Laundry: `Laundry Powder 1kg|pack|690|WashWell|48|q=1
Laundry Soap 115g|bar|130|WashWell|46|q=4
Laundry Liquid 1L|bottle|1290|WashWell|14|q=1
Fabric Softener 500ml|bottle|790|WashWell|10|q=1`,
    Cleaning: `Dishwash Liquid 500ml|bottle|490|SparkHome|46|
Dishwash Bar 100g|bar|90|SparkHome|40|q=4
Floor Cleaner 500ml|bottle|560|SparkHome|24|
Toilet Cleaner 500ml|bottle|520|SparkHome|26|
Bleach 500ml|bottle|290|SparkHome|16|
Scrub Pad (3)|pack|180|SparkHome|24|
Ekel Broom|each|420|SparkHome|8|
Mosquito Coils (10)|box|220|SparkHome|36|t=monsoon`,
    'Paper & Kitchen': `Toilet Rolls (4)|pack|480|SoftLeaf|36|
Kitchen Towels (2)|pack|520|SoftLeaf|16|
Tissue Box (100)|box|290|SoftLeaf|24|
Garbage Bags (20)|pack|390|SoftLeaf|26|
Aluminium Foil 5m|roll|490|SoftLeaf|9|
Candles (6)|pack|240|SoftLeaf|16|t=monsoon
Match Box (10)|pack|120|SoftLeaf|24|
Incense Sticks (50)|pack|180|SoftLeaf|28|t=festive
LED Bulb 9W|each|490|LumaTech|18|
AA Batteries (4)|pack|480|LumaTech|16|`,
  } },
  'Stationery & Seasonal': { margin: 0.28, shelf: 0, alert: 0, maxQty: 3, subs: {
    Stationery: `Exercise Book 120 Pages|each|160|PenPoint|22|q=8 t=schoolstart
CR Book 160 Pages|each|390|PenPoint|9|q=5 t=schoolstart
Ballpoint Pen|each|40|PenPoint|28|q=6 t=schoolstart
Pencil Pack (12)|pack|290|PenPoint|9|t=schoolstart
Colour Pencils (12)|box|490|PenPoint|6|t=schoolstart
Geometry Box|box|590|PenPoint|4|t=schoolstart`,
    Seasonal: `Umbrella|each|1490|RainGuard|5|q=1 t=monsoon
Christmas Decoration Pack|pack|1250|PartyPop|2|t=xmas
Gift Wrapping Paper|roll|180|PartyPop|6|t=xmas
Clay Oil Lamps (10)|pack|250|PartyPop|5|t=festive`,
  } },
  Kitchenware: { margin: 0.3, shelf: 0, alert: 0, maxQty: 1, subs: {
    'Cookware & Tableware': `Non-Stick Frying Pan 24cm|each|3490|HomeChef|4|
Stainless Steel Saucepan|each|2790|HomeChef|3|
Plastic Food Container Set|set|1290|HomeChef|7|
Glass Tumblers (6)|set|1490|HomeChef|4|
Water Bottle 1L|each|690|HomeChef|10|t=schoolstart
Ceramic Dinner Set 24pc|set|12900|HomeChef|0.4|t=dead
Crystal Serving Bowl|each|6900|HomeChef|0.3|t=dead`,
  } },
  'Home Appliances': { margin: 0.2, shelf: 0, alert: 0, maxQty: 1, subs: {
    'Small Appliances': `Electric Kettle 1.7L|unit|5900|Kooler|1.6|t=appliance
Rice Cooker 1.8L|unit|11900|Kooler|1.5|t=appliance
Blender 1.5L|unit|13500|Kooler|1|t=appliance
Steam Iron|unit|7900|Kooler|1.1|t=appliance
Pedestal Fan 16 inch|unit|12900|Kooler|1.3|t=applianceheat`,
    'Large Appliances': `Refrigerator 250L|unit|164900|Kooler|0.35|t=appliance hp
Washing Machine 7kg|unit|118900|Kooler|0.35|t=appliance hp
LED TV 43 inch|unit|124900|LumaTech|0.45|t=appliance hp
Gas Cooker 2 Burner|unit|24900|Kooler|0.7|t=appliance hp
Microwave Oven 23L|unit|38900|Kooler|0.45|t=appliance hp`,
  } },
};

/** [name, contact city, departments or brands supplied, days between deliveries, usual terms] */
const SUPPLIERS = [
  ['Upcountry Vegetable Growers', 'Nuwara Eliya', ['Upcountry Fresh'], 1, 'cash'],
  ['Orchard Lane Fruit Traders', 'Dambulla', ['Orchard Lane'], 2, 'cash'],
  ['FarmGate Poultry & Meats', 'Kurunegala', ['FarmGate'], 2, 'bank'],
  ['Harbour Catch Seafoods', 'Negombo', ['HarbourCatch'], 1, 'cash'],
  ['OvenRise Bakers', 'Colombo', ['OvenRise'], 1, 'bank'],
  ['MeadowPure Dairies', 'Ambewela', ['MeadowPure', 'FitSip'], 2, 'bank'],
  ['Highland Meadow Lanka', 'Colombo', ['Highland Meadow', 'SpreadWell'], 7, 'credit'],
  ['Golden Paddy Mills', 'Polonnaruwa', ['GoldenPaddy', 'Royal Harvest'], 7, 'credit'],
  ['MillHouse Foods', 'Colombo', ['MillHouse', 'MorningBowl', 'QuickBowl'], 7, 'credit'],
  ['HillCrest Tea & Beverages', 'Kandy', ['HillCrest', 'Roastery Nine', 'StrongStart', 'SunGrove'], 7, 'credit'],
  ['FizzCo Bottlers', 'Colombo', ['FizzCo', 'OldIsland', 'ClearSpring', 'VoltUp'], 4, 'bank'],
  ['CrispIsle Confectionery', 'Ragama', ['CrispIsle', 'CrunchCo', 'CocoaNest', "Amma's Kitchen"], 7, 'credit'],
  ['SpiceTrail Exports', 'Matale', ['SpiceTrail', 'TableMate', 'IslandPress'], 7, 'credit'],
  ['ArcticJoy Frozen Foods', 'Colombo', ['ArcticJoy'], 5, 'bank'],
  ['CareLine Distributors', 'Colombo', ['TinySteps', 'PureGlow', 'SilkRoot', 'BrightBite', 'FreshDay'], 7, 'credit'],
  ['SparkHome Lanka', 'Kelaniya', ['WashWell', 'SparkHome', 'SoftLeaf'], 7, 'credit'],
  ['City General Merchandise', 'Colombo', ['PenPoint', 'RainGuard', 'PartyPop', 'HomeChef'], 14, 'cheque'],
  ['Kooler & LumaTech Agencies', 'Colombo', ['Kooler', 'LumaTech'], 14, 'cheque'],
];

/** Products people tend to buy together: [product, companion, probability] */
const BOUGHT_TOGETHER = [
  ['Sandwich Bread 450g', 'Margarine 250g', 0.22],
  ['Sandwich Bread 450g', 'Salted Butter 200g', 0.12],
  ['Sandwich Bread 450g', 'Strawberry Jam 450g', 0.09],
  ['Ceylon Black Tea 400g', 'White Sugar 1kg', 0.38],
  ['Ceylon Black Tea 400g', 'Full Cream Milk Powder 400g', 0.3],
  ['Nadu Rice 5kg', 'Red Lentils 500g', 0.34],
  ['Nadu Rice 5kg', 'Coconut', 0.3],
  ['Samba Rice 5kg', 'Curry Powder 250g', 0.2],
  ['Spaghetti 400g', 'Tomato Sauce 400g', 0.4],
  ['Burger Buns (4)', 'Chicken Sausages 500g', 0.28],
  ['Baby Diapers M (42)', 'Baby Wipes (80)', 0.42],
  ['Baby Diapers L (36)', 'Baby Wipes (80)', 0.42],
  ['Potato Chips 100g', 'Cola 1.5L', 0.3],
  ['Whole Chicken 1kg', 'Roasted Curry Powder 250g', 0.22],
  ['Instant Noodles 74g', 'Brown Eggs (10)', 0.15],
  ['Toothpaste 120g', 'Toothbrush', 0.14],
];

function buildProducts() {
  const products = [];
  for (const [category, d] of Object.entries(DEPARTMENTS)) {
    for (const [sub, text] of Object.entries(d.subs)) {
      for (const line of text.split('\n')) {
        const [name, unit, price, brand, pop, opts = ''] = line.trim().split('|');
        const o = { s: d.shelf, q: d.maxQty };
        for (const part of opts.split(' ').filter(Boolean)) {
          const [k, v] = part.split('=');
          o[k] = v === undefined ? true : Number.isNaN(+v) ? v : +v;
        }
        products.push({
          i: products.length, name, unit, brand, category, sub, price: +price, pop: +pop,
          margin: d.margin, shelf: o.s, alert: Math.min(d.alert, Math.max(1, Math.floor(o.s / 4))), maxQty: o.q, tag: o.t || '', hp: !!o.hp,
        });
      }
    }
  }
  return products;
}

module.exports = { DEPARTMENTS, SUPPLIERS, BOUGHT_TOGETHER, buildProducts };
