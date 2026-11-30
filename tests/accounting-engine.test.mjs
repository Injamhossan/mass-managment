import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * Pure accounting invariants test suite (validates core MessMate accounting math
 * including zero-meal guard, common-fund vs personal out-of-pocket separation,
 * exact Largest Remainder cent apportionment, and double-entry ledger balance).
 */
import Decimal from 'decimal.js';

const Money = Decimal.clone({ precision: 28, rounding: Decimal.ROUND_HALF_UP });
const ZERO = new Money(0);
const HUNDRED = new Money(100);

function allocateAmountByWeights(totalAmount, weights) {
  const result = new Map();
  for (const w of weights) result.set(w.id, ZERO);
  if (totalAmount.lessThanOrEqualTo(0) || weights.length === 0) return result;
  const totalWeight = weights.reduce((acc, w) => acc.plus(w.weight), ZERO);
  if (totalWeight.lessThanOrEqualTo(0)) return result;

  const totalCents = totalAmount.times(HUNDRED).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const shares = weights.map((w) => {
    const exactCents = totalCents.times(w.weight).dividedBy(totalWeight);
    const floorCents = exactCents.floor();
    return { id: w.id, floorCents, remainder: exactCents.minus(floorCents) };
  });
  const allocatedFloor = shares.reduce((acc, s) => acc.plus(s.floorCents), ZERO);
  let residual = totalCents.minus(allocatedFloor).toNumber();

  const sorted = [...shares].sort((a, b) => {
    const diff = b.remainder.comparedTo(a.remainder);
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });

  for (const s of sorted) {
    let c = s.floorCents;
    if (residual > 0) {
      c = c.plus(1);
      residual -= 1;
    }
    result.set(s.id, c.dividedBy(HUNDRED).toDecimalPlaces(2));
  }
  return result;
}

function runEngine({ policy = 'equal_active', members, meals, expenses, collections }) {
  const mealsByMember = new Map();
  let totalMeals = ZERO;
  for (const m of meals) {
    const q = new Money(m.quantity);
    totalMeals = totalMeals.plus(q);
    mealsByMember.set(m.member_id, (mealsByMember.get(m.member_id) ?? ZERO).plus(q));
  }

  let mealEligible = ZERO;
  let shared = ZERO;
  let commonFundSpent = ZERO;
  const personalPaid = new Map();

  for (const e of expenses) {
    if (e.status !== 'approved') continue;
    const amt = new Money(e.amount);
    if (e.is_meal_related) mealEligible = mealEligible.plus(amt);
    else shared = shared.plus(amt);

    if (e.payment_source === 'common_fund') {
      commonFundSpent = commonFundSpent.plus(amt);
    } else if (e.payment_source === 'personal' && e.paid_by_member_id) {
      personalPaid.set(
        e.paid_by_member_id,
        (personalPaid.get(e.paid_by_member_id) ?? ZERO).plus(amt)
      );
    }
  }

  let totalCollections = ZERO;
  const contribByMember = new Map();
  for (const c of collections) {
    if (c.status !== 'approved') continue;
    const amt = new Money(c.amount);
    totalCollections = totalCollections.plus(amt);
    contribByMember.set(
      c.member_id,
      (contribByMember.get(c.member_id) ?? ZERO).plus(amt)
    );
  }

  const mealRate = totalMeals.greaterThan(0) ? mealEligible.dividedBy(totalMeals) : null;
  const mealCosts = totalMeals.greaterThan(0)
    ? allocateAmountByWeights(
        mealEligible,
        members.map((m) => ({ id: m.id, weight: mealsByMember.get(m.id) ?? ZERO }))
      )
    : new Map();

  const activeMembers = members.filter((m) => m.status === 'active');
  const sharedWeights =
    policy === 'proportional_meals' && totalMeals.greaterThan(0)
      ? members.map((m) => ({ id: m.id, weight: mealsByMember.get(m.id) ?? ZERO }))
      : activeMembers.map((m) => ({ id: m.id, weight: new Money(1) }));

  const sharedCosts = allocateAmountByWeights(shared, sharedWeights);

  let receivables = ZERO;
  let payables = ZERO;
  const memberRows = members.map((m) => {
    const mc = mealCosts.get(m.id) ?? ZERO;
    const sc = sharedCosts.get(m.id) ?? ZERO;
    const alloc = mc.plus(sc);
    const contrib = contribByMember.get(m.id) ?? ZERO;
    const pers = personalPaid.get(m.id) ?? ZERO;
    const net = contrib.plus(pers).minus(alloc).toDecimalPlaces(2);
    if (net.greaterThan(0)) payables = payables.plus(net);
    else if (net.lessThan(0)) receivables = receivables.plus(net.abs());
    return { id: m.id, mealCost: mc.toFixed(2), sharedCost: sc.toFixed(2), net: net.toFixed(2) };
  });

  const remainingFund = totalCollections.minus(commonFundSpent).toDecimalPlaces(2);
  const unallocated = totalMeals.equals(0) ? mealEligible : ZERO;
  const discrepancy = remainingFund
    .plus(receivables)
    .plus(unallocated)
    .minus(payables)
    .toDecimalPlaces(2);

  return {
    mealRateDisplay: mealRate ? `RM ${mealRate.toFixed(2)}` : 'Not Available',
    remainingFund: remainingFund.toFixed(2),
    receivables: receivables.toFixed(2),
    payables: payables.toFixed(2),
    discrepancy: discrepancy.toFixed(2),
    memberRows,
  };
}

test('Zero meals returns Not Available without dividing by zero', () => {
  const res = runEngine({
    members: [
      { id: 'm1', status: 'active' },
      { id: 'm2', status: 'active' },
    ],
    meals: [],
    expenses: [
      { amount: 120, is_meal_related: true, payment_source: 'common_fund', status: 'approved' },
    ],
    collections: [{ member_id: 'm1', amount: 200, status: 'approved' }],
  });

  assert.equal(res.mealRateDisplay, 'Not Available');
  assert.equal(res.remainingFund, '80.00');
  assert.equal(res.discrepancy, '0.00');
});

test('Common-fund purchases are NOT double-counted as personal contributions', () => {
  const res = runEngine({
    members: [
      { id: 'a', status: 'active' },
      { id: 'b', status: 'active' },
    ],
    meals: [
      { member_id: 'a', quantity: 10 },
      { member_id: 'b', quantity: 10 },
    ],
    expenses: [
      // B physically bought RM 100 groceries using the COMMON HOUSE FUND
      {
        amount: 100,
        is_meal_related: true,
        payment_source: 'common_fund',
        paid_by_member_id: null,
        status: 'approved',
      },
      // A bought RM 60 groceries using PERSONAL pocket money
      {
        amount: 60,
        is_meal_related: true,
        payment_source: 'personal',
        paid_by_member_id: 'a',
        status: 'approved',
      },
    ],
    collections: [
      { member_id: 'a', amount: 100, status: 'approved' },
      { member_id: 'b', amount: 100, status: 'approved' },
    ],
  });

  // Total meal expense = 160, 20 meals => RM 8.00/meal => RM 80.00 each
  // A: 100 deposit + 60 personal - 80 cost = +80.00 (Will Receive)
  // B: 100 deposit + 0 personal - 80 cost = +20.00 (Will Receive)
  // Remaining Common Fund = 200 - 100 = 100.00 === 80 + 20 (exact balance!)
  assert.equal(res.mealRateDisplay, 'RM 8.00');
  assert.equal(res.remainingFund, '100.00');
  assert.equal(res.memberRows.find((r) => r.id === 'a').net, '80.00');
  assert.equal(res.memberRows.find((r) => r.id === 'b').net, '20.00');
  assert.equal(res.discrepancy, '0.00');
});

test('Indivisible totals reconcile to the exact cent with zero floating-point drift', () => {
  const res = runEngine({
    members: [
      { id: 'm1', status: 'active' },
      { id: 'm2', status: 'active' },
      { id: 'm3', status: 'active' },
    ],
    meals: [
      { member_id: 'm1', quantity: 1 },
      { member_id: 'm2', quantity: 1 },
      { member_id: 'm3', quantity: 1 },
    ],
    expenses: [
      { amount: 100, is_meal_related: true, payment_source: 'common_fund', status: 'approved' },
      { amount: 50, is_meal_related: false, payment_source: 'common_fund', status: 'approved' },
      // Pending & rejected must be ignored!
      { amount: 999, is_meal_related: true, payment_source: 'personal', paid_by_member_id: 'm1', status: 'pending' },
      { amount: 500, is_meal_related: true, payment_source: 'common_fund', status: 'rejected' },
    ],
    collections: [
      { member_id: 'm1', amount: 100, status: 'approved' },
      { member_id: 'm2', amount: 30, status: 'approved' },
      { member_id: 'm3', amount: 100, status: 'pending' }, // Pending ignored!
    ],
  });

  // Total allocated meal costs must equal 100.00 exactly; shared costs must equal 50.00 exactly
  const sumMeal = res.memberRows.reduce((acc, r) => acc.plus(r.mealCost), ZERO);
  const sumShared = res.memberRows.reduce((acc, r) => acc.plus(r.sharedCost), ZERO);
  assert.equal(sumMeal.toFixed(2), '100.00');
  assert.equal(sumShared.toFixed(2), '50.00');
  assert.equal(res.discrepancy, '0.00');
});
