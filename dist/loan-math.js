'use strict';

const loanMath = (() => {
  const dayMillis = 86400000;
  function dateNumber(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new RangeError('Укажите дату платежа.');
    const timestamp = Date.parse(date + 'T00:00:00Z');
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date) {
      throw new RangeError('Укажите дату платежа.');
    }
    return timestamp;
  }

  function dueDate(first, index, anchorDay = Number(first.slice(8))) {
    const date = new Date(dateNumber(first));
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + index;
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(anchorDay, lastDay))).toISOString().slice(0, 10);
  }

  function validate(loan) {
    if (!Number.isSafeInteger(loan.balance) || loan.balance < 0 ||
        !Number.isInteger(loan.months) || loan.months < 1 || loan.months > 1200 ||
        !Number.isFinite(loan.rate) || loan.rate < 0 || loan.rate > 100 ||
        !['annuity', 'differential'].includes(loan.type) ||
        (loan.payment != null && (!Number.isSafeInteger(loan.payment) || loan.payment <= 0))) {
      throw new RangeError('Проверьте остаток, ставку, срок и сумму платежа.');
    }
    dateNumber(loan.nextDate);
  }

  function installment(balance, rate, months, type) {
    if (!balance) return 0;
    const principal = Math.ceil(balance / months);
    if (type === 'differential') return principal + Math.round(balance * rate);
    return rate ? Math.ceil(balance * rate / -Math.expm1(-months * Math.log1p(rate))) : principal;
  }

  function schedule(loan, options = {}) {
    validate(loan);
    const rate = loan.rate / 1200;
    const payment = loan.payment ?? installment(loan.balance, rate, loan.months, loan.type);
    const differential = options.principal ?? loan.principalPerMonth ?? Math.ceil(loan.balance / loan.months);
    const limit = options.maxMonths ?? loan.months;
    const rows = [];
    let balance = loan.balance;

    for (let index = 0; index < limit && balance > 0; index++) {
      const firstInterest = options.firstInterest ?? loan.nextInterest;
      const interest = index === 0 && firstInterest != null ? firstInterest : Math.round(balance * rate);
      const closingCalculatedInstallment = index === limit - 1 && loan.payment == null;
      const plannedPrincipal = closingCalculatedInstallment ? balance
        : loan.type === 'differential' ? differential : payment - interest;
      if (plannedPrincipal <= 0) throw new RangeError('Платёж должен превышать начисленные проценты.');
      const principal = Math.min(balance, plannedPrincipal);
      balance -= principal;
      rows.push({
        date: dueDate(loan.nextDate, index, loan.anchorDay),
        principal, interest, amount: principal + interest, balance,
      });
    }
    return rows;
  }

  function summarize(rows, extra = 0, openingBalance = 0) {
    return {
      months: rows.length,
      nextPayment: rows[0]?.amount ?? 0,
      endDate: rows.at(-1)?.date ?? null,
      interest: rows.reduce((total, row) => total + row.interest, 0),
      total: extra + rows.reduce((total, row) => total + row.amount, 0),
      outstanding: rows.at(-1)?.balance ?? openingBalance,
    };
  }

  function simulate(loan, amount, date, strategy) {
    const baseline = schedule(loan);
    const when = dateNumber(date);
    if (!Number.isSafeInteger(amount) || amount <= 0 || !['term', 'payment'].includes(strategy)) {
      throw new RangeError('Укажите сумму и вариант досрочного погашения.');
    }
    const previous = baseline.filter(row => row.date < date);
    const balance = previous.at(-1)?.balance ?? loan.balance;
    if (amount > balance || previous.length === baseline.length) {
      throw new RangeError('На выбранную дату сумма превышает доступный остаток долга.');
    }
    const nextDate = baseline[previous.length].date;
    const priorDate = previous.at(-1)?.date ?? dueDate(loan.nextDate, -1, loan.anchorDay);
    const period = (dateNumber(nextDate) - dateNumber(priorDate)) / dayMillis;
    const elapsed = Math.min(period, Math.max(0, (when - dateNumber(priorDate)) / dayMillis));
    const rate = loan.rate / 1200;
    const remaining = balance - amount;
    const remainingFraction = (period - elapsed) / period;
    const projectedInterest = baseline[previous.length].interest;
    const accrued = Math.max(0,projectedInterest-Math.round(balance*rate*remainingFraction));
    const firstInterest = Math.max(0,projectedInterest-Math.round(amount*rate*remainingFraction));
    const months = loan.months - previous.length;
    const fixedPayment = loan.payment ?? installment(loan.balance, rate, loan.months, loan.type);
    const nextLoan = {...loan, balance: remaining, nextDate, months};
    const following = remaining ? schedule({
      ...nextLoan,
      payment: strategy === 'term' ? fixedPayment : installment(remaining, rate, months, loan.type),
    }, {
      firstInterest,
      principal: strategy === 'term' ? loan.principalPerMonth ?? Math.ceil(loan.balance / loan.months) : Math.ceil(remaining / months),
    }) : [];
    if (strategy === 'payment' && following.at(-1)?.balance) {
      const last = following.at(-1);
      last.principal += last.balance;
      last.amount += last.balance;
      last.balance = 0;
    }
    const paidInterest = remaining ? 0 : accrued;
    const after = summarize([...previous, ...following], amount + paidInterest, remaining);
    after.interest += paidInterest;
    if (!remaining) {
      after.outstanding = 0;
      after.endDate = date;
    }
    return {before: summarize(baseline, 0, loan.balance), after, remaining, accrued: paidInterest, rows: following};
  }

  return {dueDate, installment, schedule, simulate, summarize};
})();
