
const STORAGE_KEYS = {
  CONFIG: 'wg_kasse_config_v1',
  CACHED_DATA: 'wg_kasse_cached_data_v1',
  CHAT_HISTORY: 'wg_kasse_chat_history_v1'
};

const DEFAULT_CONFIG = {
  scriptUrl: '',
  secretToken: '',
  userA: 'Johannes',
  userB: 'Mitbewohner',
  activeUser: 'Johannes',
  isDemo: true // Standardmäßig Demo, bis echte Apps Script URL konfiguriert ist
};

// Beispiel-Datensatz für Sofort-Funktionalität vor dem manuellen Setup
const MOCK_DATA = {
  config: { userA: 'Johannes', userB: 'Mitbewohner' },
  balance: { netAmount: 18.45, userA: 'Johannes', userB: 'Mitbewohner' },
  transactions: [
    {
      id: 'txn_mock_1',
      date: getRelativeDateStr(0),
      description: 'Rewe City Schwabing',
      category: 'Lebensmittel',
      paidBy: 'Johannes',
      amount: 42.60,
      splitMethod: '50_50',
      shareA: 21.30,
      shareB: 21.30,
      type: 'EXPENSE',
      createdAt: getRelativeDateStr(0)
    },
    {
      id: 'txn_mock_2',
      date: getRelativeDateStr(-2),
      description: 'dm Drogeriemarkt',
      category: 'Haushalt/Drogerie',
      paidBy: 'Mitbewohner',
      amount: 15.90,
      splitMethod: '50_50',
      shareA: 7.95,
      shareB: 7.95,
      type: 'EXPENSE',
      createdAt: getRelativeDateStr(-2)
    },
    {
      id: 'txn_mock_3',
      date: getRelativeDateStr(-5),
      description: 'Takumi Ramen Bar',
      category: 'Restaurant/Café',
      paidBy: 'Johannes',
      amount: 38.00,
      splitMethod: '50_50',
      shareA: 19.00,
      shareB: 19.00,
      type: 'EXPENSE',
      createdAt: getRelativeDateStr(-5)
    },
    {
      id: 'txn_mock_4',
      date: getRelativeDateStr(-10),
      description: 'Schuldenausgleich via PayPal',
      category: 'Ausgleich',
      paidBy: 'Mitbewohner',
      amount: 25.00,
      splitMethod: 'SETTLEMENT',
      shareA: 0,
      shareB: 0,
      type: 'SETTLEMENT',
      createdAt: getRelativeDateStr(-10)
    },
    {
      id: 'txn_mock_5',
      date: getRelativeDateStr(-14),
      description: 'Edeka Schleißheimer Str.',
      category: 'Lebensmittel',
      paidBy: 'Johannes',
      amount: 54.30,
      splitMethod: '50_50',
      shareA: 27.15,
      shareB: 27.15,
      type: 'EXPENSE',
      createdAt: getRelativeDateStr(-14)
    }
  ],
  items: [
    {
      id: 'item_mock_1',
      transactionId: 'txn_mock_1',
      name: 'Natives Bio-Olivenöl Extra 500ml',
      quantity: 1,
      price: 6.99,
      assignedTo: 'GEMEINSAM',
      category: 'Öl & Essig',
      date: getRelativeDateStr(0),
      paidBy: 'Johannes',
      store: 'Rewe City Schwabing'
    },
    {
      id: 'item_mock_2',
      transactionId: 'txn_mock_1',
      name: 'Hokkaido-Kürbis für Suppe',
      quantity: 1,
      price: 2.49,
      assignedTo: 'GEMEINSAM',
      category: 'Lebensmittel', // Frischeware -> wird in Pantry gefiltert!
      date: getRelativeDateStr(0),
      paidBy: 'Johannes',
      store: 'Rewe City Schwabing'
    },
    {
      id: 'item_mock_3',
      transactionId: 'txn_mock_2',
      name: 'Toilettenpapier 3-lagig 8er',
      quantity: 1,
      price: 3.95,
      assignedTo: 'GEMEINSAM',
      category: 'Haushalt',
      date: getRelativeDateStr(-2),
      paidBy: 'Mitbewohner',
      store: 'dm Drogeriemarkt'
    },
    {
      id: 'item_mock_4',
      transactionId: 'txn_mock_2',
      name: 'Spülmaschinentabs All-in-1',
      quantity: 1,
      price: 5.45,
      assignedTo: 'GEMEINSAM',
      category: 'Putzmittel',
      date: getRelativeDateStr(-2),
      paidBy: 'Mitbewohner',
      store: 'dm Drogeriemarkt'
    },
    {
      id: 'item_mock_5',
      transactionId: 'txn_mock_2',
      name: 'Müllbeutel 35L mit Zugband',
      quantity: 1,
      price: 1.85,
      assignedTo: 'GEMEINSAM',
      category: 'Haushalt',
      date: getRelativeDateStr(-2),
      paidBy: 'Mitbewohner',
      store: 'dm Drogeriemarkt'
    },
    {
      id: 'item_mock_6',
      transactionId: 'txn_mock_5',
      name: 'Aceto Balsamico di Modena',
      quantity: 1,
      price: 4.29,
      assignedTo: 'GEMEINSAM',
      category: 'Öl & Essig',
      date: getRelativeDateStr(-14),
      paidBy: 'Johannes',
      store: 'Edeka Schleißheimer Str.'
    },
    {
      id: 'item_mock_7',
      transactionId: 'txn_mock_5',
      name: 'Schwarzer Pfeffer aus der Mühle',
      quantity: 1,
      price: 2.99,
      assignedTo: 'GEMEINSAM',
      category: 'Gewürze',
      date: getRelativeDateStr(-14),
      paidBy: 'Johannes',
      store: 'Edeka Schleißheimer Str.'
    },
    {
      id: 'item_mock_8',
      transactionId: 'txn_mock_5',
      name: 'Mittelscharfer Senf im Glas',
      quantity: 1,
      price: 1.29,
      assignedTo: 'GEMEINSAM',
      category: 'Kondimente',
      date: getRelativeDateStr(-20),
      paidBy: 'Mitbewohner',
      store: 'Rewe City Schwabing'
    },
    {
      id: 'item_mock_9',
      transactionId: 'txn_mock_5',
      name: 'Airfryer-Backpapier 50er Pack',
      quantity: 1,
      price: 4.99,
      assignedTo: 'GEMEINSAM',
      category: 'Haushalt',
      date: getRelativeDateStr(-25),
      paidBy: 'Johannes',
      store: 'dm Drogeriemarkt'
    },
    {
      id: 'item_mock_10',
      transactionId: 'txn_mock_5',
      name: 'Bambus Schneidebrett groß',
      quantity: 1,
      price: 8.99,
      assignedTo: 'GEMEINSAM',
      category: 'Küchenutensilien',
      date: getRelativeDateStr(-40),
      paidBy: 'Johannes',
      store: 'IKEA München'
    }
  ]
};

// Globaler App-State
let appState = {
  config: loadConfig(),
  transactions: [],
  items: [],
  balance: { netAmount: 0, userA: 'Johannes', userB: 'Mitbewohner' },
  activeTab: 'tab-saldo',
  activeInputMode: 'camera',
  activeTimeframe: 'this_month',
  activePantryCategory: 'all',
  pendingCompressedImage: null,
  reviewTransaction: null,
  reviewItems: [],
  categoryChartInstance: null,
  monthlyChartInstance: null
};

function loadConfig() {
  const saved = localStorage.getItem(STORAGE_KEYS.CONFIG);
  if (saved) {
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
    } catch (e) {
      console.warn('Fehler beim Laden der Konfiguration:', e);
    }
  }
  return { ...DEFAULT_CONFIG };
}

function saveConfig(newConfig) {
  appState.config = { ...appState.config, ...newConfig };
  localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(appState.config));
}

function loadCachedOrInitialData() {
  const cached = localStorage.getItem(STORAGE_KEYS.CACHED_DATA);
  if (cached) {
    try {
      const data = JSON.parse(cached);
      appState.transactions = data.transactions || [];
      appState.items = data.items || [];
      appState.balance = data.balance || calculateBalanceLocally(appState.transactions);
      return;
    } catch (e) {
      console.warn('Cache ungültig:', e);
    }
  }

  // Fallback auf Mock Data
  appState.transactions = [...MOCK_DATA.transactions];
  appState.items = [...MOCK_DATA.items];
  appState.balance = calculateBalanceLocally(appState.transactions);
}

function saveCache() {
  const data = {
    transactions: appState.transactions,
    items: appState.items,
    balance: appState.balance
  };
  localStorage.setItem(STORAGE_KEYS.CACHED_DATA, JSON.stringify(data));
}
