/**
 * installmentCalculator.js
 *
 * Pure math utilities for hire-purchase / installment plans.
 * No side effects — safe to use both in browser (if ever needed) and Node.js.
 */

/**
 * Calculate monthly EMI using the standard amortisation formula.
 *
 * @param {number} principal   - Amount financed (selling_price - down_payment)
 * @param {number} annualRate  - Annual interest rate in % (e.g. 12 for 12%)
 * @param {number} months      - Repayment period in months
 * @returns {number}           - Monthly EMI rounded to 2 decimal places
 */
function calculateMonthlyPayment(principal, annualRate, months) {
  if (principal <= 0 || months <= 0) return 0;
  if (annualRate === 0) return parseFloat((principal / months).toFixed(2));

  const r = annualRate / 100 / 12; // monthly rate
  const emi = (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
  return parseFloat(emi.toFixed(2));
}

/**
 * Derive the implied annual interest rate given monthly payment, principal, and period.
 * Uses binary search — accurate to 4 decimal places.
 *
 * @param {number} principal     - Amount financed
 * @param {number} months        - Repayment period in months
 * @param {number} monthlyPayment - Actual monthly payment
 * @returns {number}             - Annual interest rate in % (e.g. 12.00)
 */
function calculateImpliedRate(principal, months, monthlyPayment) {
  if (principal <= 0 || months <= 0 || monthlyPayment <= 0) return 0;

  // Zero-rate check: if monthlyPayment == principal / months, rate is 0
  const zeroRateEmi = principal / months;
  if (Math.abs(monthlyPayment - zeroRateEmi) < 0.01) return 0;

  // Binary search on monthly rate [0, 10] (i.e. 0–120% annual)
  let lo = 0;
  let hi = 10; // monthly rate upper bound = 10 (1000% annual)
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    const emi = (principal * mid * Math.pow(1 + mid, months)) / (Math.pow(1 + mid, months) - 1);
    if (emi < monthlyPayment) lo = mid;
    else hi = mid;
  }
  const annualRate = ((lo + hi) / 2) * 12 * 100;
  return parseFloat(annualRate.toFixed(4));
}

/**
 * Compute total payable = down_payment + (monthly_payment * months)
 */
function calculateTotalPayable(downPayment, monthlyPayment, months) {
  return parseFloat((downPayment + monthlyPayment * months).toFixed(2));
}

/**
 * Generate an installment payment schedule array.
 *
 * @param {string}  contractUuid   - FK for each row
 * @param {string}  businessId
 * @param {number}  monthlyPayment
 * @param {number}  months
 * @param {Date}    startDate      - Date of the first payment (defaults to 1 month from now)
 * @returns {Array} Array of payment objects (without uuid)
 */
function buildSchedule(contractUuid, businessId, monthlyPayment, months, startDate) {
  const base = startDate ? new Date(startDate) : new Date();
  const schedule = [];

  for (let i = 1; i <= months; i++) {
    const due = new Date(base);
    due.setMonth(due.getMonth() + i);
    schedule.push({
      business_id: businessId,
      contract_uuid: contractUuid,
      payment_number: i,
      due_date: due.toISOString().split('T')[0],
      amount: monthlyPayment,
      status: 'pending',
    });
  }

  return schedule;
}

module.exports = {
  calculateMonthlyPayment,
  calculateImpliedRate,
  calculateTotalPayable,
  buildSchedule,
};
