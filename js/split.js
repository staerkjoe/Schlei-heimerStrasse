function computeShares(amount, paidBy, splitMethod) {
  const total = Number(amount) || 0;
  const userA = appState.config.userA;
  const payerIsA = paidBy === userA;
  const roundCent = v => Math.round(v * 100) / 100;

  let shareA;
  if (splitMethod === '100_USER_A') {
    shareA = payerIsA ? total : 0;
  } else if (splitMethod === '100_USER_B') {
    shareA = payerIsA ? 0 : total;
  } else if (typeof splitMethod === 'string' && splitMethod.startsWith('CUSTOM:')) {
    const [partsA, partsB] = splitMethod.split(':').slice(1).map(Number);
    const sum = partsA + partsB;
    shareA = sum > 0 ? roundCent(total * partsA / sum) : roundCent(total / 2);
  } else {
    shareA = roundCent(total / 2);
  }

  return { shareA, shareB: roundCent(total - shareA) };
}
