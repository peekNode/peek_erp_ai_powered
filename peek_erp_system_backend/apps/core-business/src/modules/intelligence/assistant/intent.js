'use strict';

/**
 * Local intent step: recognises common questions in English, Tamil and Sinhala (including
 * Tamil/Sinhala typed in English letters) and names the tool that answers them. It costs
 * nothing, and it lets the figures travel with the question, so the model is called once
 * instead of twice. When unsure it returns null and the model chooses the tools itself.
 */

const { TOOLS } = require('../tools');
const { t } = require('../locales');

// Drafts are never prepared by guessing from an earlier question
const KNOWN = new Set(TOOLS.filter((x) => !x.writes).map((x) => x.name));

const simple = (s) => s.toLowerCase().replace(/[\s?!.]+/g, ' ').trim();
const PREPARE_ORDERS = new Set(['en', 'ta', 'si'].map((lang) => simple(t(lang, 'questions.prepare_action'))));
// The whole sentence must fit: "order 50 milk from CareLine" holds details only the model can read
const PREPARE = [
  ['purchase_order', /^(?:please )?(?:prepare|create|draft|make) (?:the |an? )?(?:purchase )?orders?(?: for (?:the )?(?:low stock|products? running low|what is running low))?(?: (?:for|at|in) (?<branch>.+))?$/],
  ['stock_transfer', /^(?:please )?(?:prepare|create|draft|make) (?:the |an? )?(?:stock )?transfers?(?: (?:for|to) (?<branch>.+))?$/],
  ['expired_write_off', /^(?:please )?(?:(?:prepare|create|draft|make) (?:the |an? )?)?write.?offs?(?: (?:of|for))?(?: the)? expired (?:stock|products)(?: (?:for|at|in) (?<branch>.+))?$/],
];

/** A clear request for drafts without details. The system works out what goes into them. */
function detectPrepare(text, branches) {
  const s = simple(text);
  if (PREPARE_ORDERS.has(s)) return { tool: 'prepare_action', args: { type: 'purchase_order' }, confident: true };
  for (const [type, re] of PREPARE) {
    const m = re.exec(s);
    if (!m) continue;
    const name = m.groups.branch;
    if (!name) return { tool: 'prepare_action', args: { type }, confident: true };
    const branch = branches.find((b) => simple(b.name) === name.replace(/ branch$/, ''));
    const all = /^(all|every) (the )?branch(es)?$/.test(name);
    return branch || all ? { tool: 'prepare_action', args: { type, ...(branch && { branch: branch.name }) }, confident: true } : null;
  }
  return null;
}

// First match wins within a group; two matches in different groups mean "not sure".
const INTENTS = [
  ['get_business_report', {}, /\breport\b|summary of (the )?(day|week|month)|அறிக்கை|වාර්තාව/i],
  ['get_business_alerts', {}, /\bimprove|\battention\b|\brisks?\b|business health|what.*(wrong|problem)|\badvice\b|மேம்படுத்த|பிரச்சின|கவனிக்க|වැඩිදියුණු|ගැටලු|අවදානම/i],
  ['explain_sales_change', {}, /\bwhy\b.*\b(sales?|revenue|business)\b|\b(sales?|revenue)\b.*\bwhy\b|ஏன்.*(விற்பனை|வருமானம்)|(விற்பனை|வருமானம்).*ஏன்|(විකුණුම්|ආදායම).*ඇයි|ඇයි.*(විකුණුම්|ආදායම)/i],
  ['get_stock_risks', { kind: 'expiring' }, /\bexpir|காலாவதி|කල් ?ඉකුත්/i],
  ['get_stock_risks', { kind: 'dead' }, /dead stock|not selling|slow.?mov|விற்காத|නොවිකිණෙන/i],
  ['get_stock_risks', { kind: 'overstock' }, /over.?stock|too much stock|அதிக(மான)? கையிருப்பு|අතිරික්ත තොග/i],
  ['get_stock_risks', { kind: 'write_offs' }, /\bwaste|write.?offs?|thrown? away|shrinkage|missing stock|விரயம்|නාස්ති/i],
  ['get_stock_risks', { kind: 'value' }, /(stock|inventory) (value|worth)|கையிருப்பு மதிப்பு|තොග(වල)? වටිනාකම/i],
  ['get_reorder_suggestions', {}, /running (low|out)|low stock|out of stock|re-?order|need to (buy|order)|what (should|to) .*order|குறைந்து|முடிந்து|கையிருப்பில் இல்லை|අඩු වෙමින්|තොග අවසන්|ඇණවුම් කළ යුතු/i],
  ['get_outstanding_payments', { type: 'payable' }, /\bwe owe\b|owe (to )?suppliers|\bpayables?\b|வழங்குநர்களுக்கு.*(தர|செலுத்த)|සැපයුම්කරුවන්ට.*ගෙවිය/i],
  ['get_outstanding_payments', { type: 'receivable' }, /owes? us|\breceivables?\b|\bdebt|\boverdue\b|பணம் தர வேண்டும்|கடன்|අපට.*ගෙවිය|ණය/i],
  ['get_outstanding_payments', {}, /outstanding|unpaid|நிலுவை|හිඟ/i],
  ['get_cash_flow', {}, /cash ?flow|money (in|out)\b|பணப் ?புழக்கம்|මුදල් ප්‍?රවාහ/i],
  ['get_purchases', {}, /\bpurchas|\bsuppliers?\b|கொள்முத|வழங்குந|මිලදී ගැනීම|සැපයුම්කරු/i],
  ['get_profit_loss', {}, /\bprofit|\bexpenses?\b|\bP ?& ?L\b|\bloss\b|இலாப|லாப|செலவுகள்|ලාභ|වියදම්|\blabam\b|\blaba\b/i],
  ['get_customers', { kind: 'lapsed' }, /(stopped|not) (buying|coming|bought|purchased?)|haven'?t (bought|purchased|visited)|lapsed|churn|lost customers|வராத வாடிக்கையாளர்|නොපැමිණෙන/i],
  ['get_customers', { kind: 'top' }, /(best|top|loyal).*customers?|customers?.*(most|best)|சிறந்த வாடிக்கையாளர்|හොඳම පාරිභෝගික/i],
  ['get_staff_activity', {}, /\bcashiers?\b|\bstaff\b|\bemployees?\b|\brefunds?\b|காசாளர்|பணியாளர்|අයකැමි|සේවක/i],
  ['get_forecast', {}, /forecast|predict|\bexpect|next (week|month|days)|coming (week|days)|முன்கணிப்பு|வரும் (நாட்|வார)|පුරෝකථන|ඉදිරි (දින|සති)/i],
  ['compare_branches', {}, /(which|best|worst|compare).*branch|branch(es)?.*(best|worst|compar|rank)|எந்தக்? கிளை|கிளைகளை|හොඳම ශාඛාව|ශාඛා (සසඳ|සංසන්ද)/i],
  ['get_sales_patterns', { by: 'hour' }, /(busiest|peak) (hour|time)|what time/i],
  ['get_sales_patterns', { by: 'bought_together' }, /bought together|buy together|சேர்த்து வாங்க|එකට මිලදී/i],
  ['get_sales_patterns', { by: 'payment_method' }, /payment method|cash (or|vs|versus) card/i],
  ['get_sales_trend', {}, /(sales|revenue|profit) (trend|history|by (day|week|month)|over time)|trend (of|in|for) (the )?(sales|revenue)|daily (sales|revenue)|விற்பனை(ப்)? போக்கு|විකුණුම් (ප්‍රවණතා|රටා)/i],
  ['get_product_sales', { rank: 'lowest_margin' }, /low(est)? margin/i],
  ['get_product_sales', { rank: 'decline' }, /products?.*(declin|falling|dropp)/i],
  ['get_product_sales', {}, /(top|best).?(selling)? (products?|items?|sellers?)|selling (most|best)|sells? (the )?(most|best)|அதிகம் விற்ற|වැඩිපුරම විකු/i],
  ['get_business_overview', {}, /\b(sales?|revenue|turnover|income)\b|\bhow (is|are) (the )?(business|shop|we)\b|விற்பனை|வருமானம்|විකුණුම්|ආදායම|\bvitpanai\b|\bvikunum\b/i],
];

// Intents that also contain the words of a broader one listed later
const BROAD = new Set(['get_business_overview', 'get_product_sales', 'get_purchases', 'get_profit_loss']);

const PERIOD_WORDS = [
  ['yesterday', /yesterday|நேற்று|நேற்றைய|ඊයේ|\bnetru\b|\bneththu\b|\biye\b/i],
  ['today', /\btoday|இன்று|இன்றைய|අද(?=\s|$)|\bindru\b|\binru\b|\bada\b/i],
  ['last_week', /(last|previous|past) week|கடந்த வார|போன வார|ගිය සති|පසුගිය සති/i],
  ['this_week', /this week|இந்த வார|මේ සති|මෙම සති/i],
  ['last_month', /(last|previous|past) month|கடந்த மாத|போன மாத|ගිය මාස|පසුගිය මාස/i],
  ['this_month', /this month|இந்த மாத|මේ මාස|මෙම මාස/i],
  ['last_7_days', /(last|past) (7|seven) days/i],
  ['last_30_days', /(last|past) (30|thirty) days/i],
  ['last_90_days', /(last|past) (90|ninety) days|(last|past) (3|three) months|last quarter/i],
  ['last_365_days', /this year|(last|past) (year|12 months|365 days)|இந்த வருட|මේ අවුරුද්ද|මෙම වසර/i],
];

// Dates this step cannot read: leave those questions to the model
const OTHER_DATES =
  /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|in may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)\b|\b20\d\d\b|\d{1,2}[/.-]\d{1,2}|\bago\b|\bsince\b|\bbetween\b|\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|ஜனவரி|பெப்ரவரி|மார்ச்|ஏப்ரல்|ஜூன்|ஜூலை|ஆகஸ்ட்|செப்டம்பர்|ஒக்டோபர்|நவம்பர்|டிசம்பர்|ජනවාරි|පෙබරවාරි|මාර්තු|අප්‍රේල්|ජූනි|ජූලි|අගෝස්තු|සැප්තැම්බර්|ඔක්තෝබර්|නොවැම්බර්|දෙසැම්බර්/i;
const BRANCH_WORD = /\bbranch\b|கிளை|ශාඛා/i;
const FOLLOW_UP = /^(and|what about|how about|then|also)\b|எப்படி\?*$|කොහොමද\?*$/i;

function detectPeriods(text) {
  return PERIOD_WORDS.filter(([, re]) => re.test(text)).map(([name]) => name);
}

/** Branch names the user may see that are mentioned in the text. */
function mentionedBranches(text, branches) {
  const lower = text.toLowerCase();
  return branches.filter((b) => {
    const words = b.name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3 && !['branch', 'shop', 'store', 'main', 'city', 'super', 'market', 'supermarket'].includes(w));
    return words.some((w) => new RegExp(`(^|[^\\p{L}])${w}([^\\p{L}]|$)`, 'u').test(lower));
  });
}

/**
 * @param {string} text  the question
 * @param {{ branches: {name}[] }} ctx
 * @param {{ tool, args } | null} previous  the last tool of this conversation
 * @returns {{ tool, args, confident } | null}
 */
function detectIntent(text, ctx, previous = null) {
  const prepare = detectPrepare(text, ctx.branches);
  if (prepare) return prepare;
  const periods = detectPeriods(text);
  const branches = mentionedBranches(text, ctx.branches);
  let matches = INTENTS.filter(([, , re]) => re.test(text));
  if (matches.length > 1) {
    const specific = matches.filter(([tool]) => !BROAD.has(tool));
    if (specific.length) matches = specific;
    else matches = [matches[0]];
  }

  let tool;
  let args;
  let confident;
  if (matches.length) {
    [tool, args] = matches[0];
    confident = new Set(matches.map(([name]) => name)).size === 1;
  } else if (previous && KNOWN.has(previous.tool) && (periods.length || branches.length) && text.length < 80) {
    // "What about yesterday?" repeats the previous question for another period or branch
    ({ tool } = previous);
    const { period: _p, from: _f, to: _t, ...rest } = previous.args || {};
    args = periods.length ? rest : { ...previous.args };
    confident = FOLLOW_UP.test(text.trim()) || text.trim().split(/\s+/).length <= 5;
  } else {
    return null;
  }

  args = { ...args };
  const definition = TOOLS.find((t) => t.name === tool);
  if (periods.length && definition.params.includes('period')) args.period = periods[0];
  if (branches.length === 1 && definition.params.includes('branch')) args.branch = branches[0].name;

  if (
    periods.length > 1 ||
    branches.length > 1 ||
    OTHER_DATES.test(text) ||
    (BRANCH_WORD.test(text) && !branches.length && tool !== 'compare_branches') ||
    text.length > 160
  ) {
    confident = false;
  }
  return { tool, args, confident };
}

module.exports = { detectIntent, detectPeriods, mentionedBranches };
