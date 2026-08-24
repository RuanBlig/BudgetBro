import fs from 'fs';
import path from 'path';
import { initializeApp, getApps } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, setDoc, deleteDoc, writeBatch, query, where } from 'firebase/firestore';
import { User, Budget, Section, Item, Goal, Policy, BudgetType, BUDGET_TEMPLATES } from '../types.js';

const DB_FILE = path.join(process.cwd(), 'data', 'db.json');

// Read firebase-applet-config.json
const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
let config: any = {};
if (fs.existsSync(configPath)) {
  try {
    config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  } catch (err) {
    console.error('Failed to parse firebase-applet-config.json', err);
  }
}

let appInstance: any;
if (getApps().length === 0) {
  appInstance = initializeApp(config);
} else {
  appInstance = getApps()[0];
}

const firestore = getFirestore(appInstance, config.firestoreDatabaseId);

interface Schema {
  users: User[];
  budgets: Budget[];
  sections: Section[];
  items: Item[];
  goals: Goal[];
  policies: Policy[];
}

const defaultSchema: Schema = {
  users: [],
  budgets: [],
  sections: [],
  items: [],
  goals: [],
  policies: []
};

// Initialize DB file
function initDb() {
  const dir = path.dirname(DB_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(defaultSchema, null, 2));
  }
}

function readDb(): Schema {
  try {
    initDb();
    const data = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading database file, resetting to default', err);
    return defaultSchema;
  }
}

function writeDb(schema: Schema) {
  try {
    initDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(schema, null, 2));
  } catch (err) {
    console.error('Error writing to database file', err);
  }
}

export const db = {
  /**
   * One-time or boot-time hydration to download Firestore collections and cache them in local db.json.
   * If there is any existing local data in db.json (such as pre-migration data), we can upload it to Firestore.
   */
  loadFromFirestore: async () => {
    console.log('Hydrating database cache from Firestore using Client SDK...');
    try {
      const usersSnap = await getDocs(collection(firestore, 'users'));
      const budgetsSnap = await getDocs(collection(firestore, 'budgets'));
      const sectionsSnap = await getDocs(collection(firestore, 'sections'));
      const itemsSnap = await getDocs(collection(firestore, 'items'));
      const goalsSnap = await getDocs(collection(firestore, 'goals'));
      const policiesSnap = await getDocs(collection(firestore, 'policies')).catch(() => ({ docs: [] } as any));

      const users = usersSnap.docs.map(doc => doc.data() as User);
      const budgets = budgetsSnap.docs.map(doc => doc.data() as Budget);
      const sections = sectionsSnap.docs.map(doc => doc.data() as Section);
      const items = itemsSnap.docs.map(doc => doc.data() as Item);
      const goals = goalsSnap.docs.map(doc => doc.data() as Goal);
      const policies = policiesSnap.docs.map(doc => doc.data() as Policy);

      // Perform a check: If Firestore is empty but our local db.json has records, migrate local to Firestore
      const local = readDb();
      const hasLocalData = local.users.length > 0 || local.budgets.length > 0;
      const isFirestoreEmpty = users.length === 0 && budgets.length === 0;

      if (hasLocalData && isFirestoreEmpty) {
        console.log('Detected local data but empty Firestore. Performing automatic migration to Cloud Firestore...');
        const batch = writeBatch(firestore);
        
        local.users.forEach(u => batch.set(doc(firestore, 'users', u.id), u));
        local.budgets.forEach(b => batch.set(doc(firestore, 'budgets', b.id), b));
        local.sections.forEach(s => batch.set(doc(firestore, 'sections', s.id), s));
        local.items.forEach(i => batch.set(doc(firestore, 'items', i.id), i));
        local.goals.forEach(g => batch.set(doc(firestore, 'goals', g.id), g));
        (local.policies || []).forEach(p => batch.set(doc(firestore, 'policies', p.id), p));

        await batch.commit();
        console.log('Migration to Cloud Firestore completed successfully!');
        return;
      }

      const schema: Schema = {
        users,
        budgets,
        sections,
        items,
        goals,
        policies: policies || []
      };

      writeDb(schema);
      console.log(`Database cache hydrated successfully from Firestore. Loaded: ${users.length} users, ${budgets.length} budgets, ${sections.length} sections, ${items.length} items, ${goals.length} goals, ${policies.length} policies`);
    } catch (err) {
      console.error('Failed to hydrate database cache from Firestore. Using local fallback db.json.', err);
    }
  },

  // Users
  getUsers: (): User[] => {
    return readDb().users;
  },
  
  getUserById: (id: string): User | undefined => {
    return readDb().users.find(u => u.id === id);
  },
  
  getUserByEmail: (email: string): User | undefined => {
    return readDb().users.find(u => u.email.toLowerCase() === email.toLowerCase());
  },
  
  createUser: (user: User): User => {
    const data = readDb();
    data.users.push(user);
    writeDb(data);

    // Async Firestore mirror
    setDoc(doc(firestore, 'users', user.id), user).catch(err => {
      console.error(`Failed to sync createUser ${user.id} to Firestore:`, err);
    });

    return user;
  },
  
  updateUser: (id: string, updates: Partial<User>): User | undefined => {
    const data = readDb();
    const index = data.users.findIndex(u => u.id === id);
    if (index === -1) return undefined;
    data.users[index] = { ...data.users[index], ...updates };
    writeDb(data);

    // Async Firestore mirror
    setDoc(doc(firestore, 'users', id), updates, { merge: true }).catch(err => {
      console.error(`Failed to sync updateUser ${id} to Firestore:`, err);
    });

    return data.users[index];
  },

  // Budgets
  getBudgetsByUserId: (userId: string): Budget[] => {
    return readDb().budgets.filter(b => b.userId === userId);
  },
  
  getBudgetById: (id: string): Budget | undefined => {
    return readDb().budgets.find(b => b.id === id);
  },
  
  createBudget: (budget: Budget): Budget => {
    const data = readDb();
    data.budgets.push(budget);
    
    // Auto-populate sections based on budgetType
    const sections: Section[] = [];
    if (budget.budgetType === 'personal') {
      BUDGET_TEMPLATES.personal.forEach((title, idx) => {
        sections.push({
          id: `sec_${Math.random().toString(36).substr(2, 9)}`,
          budgetId: budget.id,
          title,
          sortOrder: idx
        });
      });
    } else if (budget.budgetType === 'business') {
      BUDGET_TEMPLATES.business.forEach((title, idx) => {
        sections.push({
          id: `sec_${Math.random().toString(36).substr(2, 9)}`,
          budgetId: budget.id,
          title,
          sortOrder: idx
        });
      });
    } else if (budget.budgetType === 'combined') {
      // Business sections at sortOrder 0-6
      BUDGET_TEMPLATES.business.forEach((title, idx) => {
        sections.push({
          id: `sec_${Math.random().toString(36).substr(2, 9)}`,
          budgetId: budget.id,
          title,
          sortOrder: idx
        });
      });
      // Personal sections at sortOrder 10-16
      BUDGET_TEMPLATES.personal.forEach((title, idx) => {
        sections.push({
          id: `sec_${Math.random().toString(36).substr(2, 9)}`,
          budgetId: budget.id,
          title,
          sortOrder: idx + 10
        });
      });
    }
    
    data.sections.push(...sections);
    writeDb(data);

    // Async Firestore mirror
    (async () => {
      const batch = writeBatch(firestore);
      batch.set(doc(firestore, 'budgets', budget.id), budget);
      sections.forEach(sec => {
        batch.set(doc(firestore, 'sections', sec.id), sec);
      });
      await batch.commit();
    })().catch(err => {
      console.error(`Failed to sync createBudget ${budget.id} to Firestore:`, err);
    });

    return budget;
  },

  updateBudget: (id: string, updates: Partial<Budget>): Budget | undefined => {
    const data = readDb();
    const index = data.budgets.findIndex(b => b.id === id);
    if (index === -1) return undefined;
    data.budgets[index] = { ...data.budgets[index], ...updates };
    writeDb(data);

    // Async Firestore mirror
    setDoc(doc(firestore, 'budgets', id), updates, { merge: true }).catch(err => {
      console.error(`Failed to sync updateBudget ${id} to Firestore:`, err);
    });

    return data.budgets[index];
  },
  
  deleteBudget: (id: string): boolean => {
    const data = readDb();
    const budgetIndex = data.budgets.findIndex(b => b.id === id);
    if (budgetIndex === -1) return false;
    
    data.budgets.splice(budgetIndex, 1);
    data.sections = data.sections.filter(s => s.budgetId !== id);
    data.items = data.items.filter(i => i.budgetId !== id);
    writeDb(data);

    // Async Firestore mirror
    (async () => {
      const batch = writeBatch(firestore);
      batch.delete(doc(firestore, 'budgets', id));
      
      const sectionsSnap = await getDocs(query(collection(firestore, 'sections'), where('budgetId', '==', id)));
      sectionsSnap.docs.forEach(docSnap => batch.delete(docSnap.ref));
      
      const itemsSnap = await getDocs(query(collection(firestore, 'items'), where('budgetId', '==', id)));
      itemsSnap.docs.forEach(docSnap => batch.delete(docSnap.ref));
      
      await batch.commit();
    })().catch(err => {
      console.error(`Failed to sync deleteBudget ${id} in Firestore:`, err);
    });

    return true;
  },

  // Sections
  getSectionsByBudgetId: (budgetId: string): Section[] => {
    return readDb().sections.filter(s => s.budgetId === budgetId).sort((a, b) => a.sortOrder - b.sortOrder);
  },
  
  createSection: (section: Section): Section => {
    const data = readDb();
    data.sections.push(section);
    writeDb(data);

    // Async Firestore mirror
    setDoc(doc(firestore, 'sections', section.id), section).catch(err => {
      console.error(`Failed to sync createSection ${section.id} to Firestore:`, err);
    });

    return section;
  },

  // Items
  getItemsByBudgetId: (budgetId: string): Item[] => {
    return readDb().items.filter(i => i.budgetId === budgetId).sort((a, b) => a.sortOrder - b.sortOrder);
  },
  
  createItem: (item: Item): Item => {
    const data = readDb();
    data.items.push(item);
    writeDb(data);

    // Async Firestore mirror
    setDoc(doc(firestore, 'items', item.id), item).catch(err => {
      console.error(`Failed to sync createItem ${item.id} to Firestore:`, err);
    });

    return item;
  },
  
  updateItem: (id: string, updates: Partial<Item>): Item | undefined => {
    const data = readDb();
    const index = data.items.findIndex(i => i.id === id);
    if (index === -1) return undefined;
    data.items[index] = { ...data.items[index], ...updates };
    writeDb(data);

    // Async Firestore mirror
    setDoc(doc(firestore, 'items', id), updates, { merge: true }).catch(err => {
      console.error(`Failed to sync updateItem ${id} to Firestore:`, err);
    });

    return data.items[index];
  },
  
  deleteItem: (id: string): boolean => {
    const data = readDb();
    const index = data.items.findIndex(i => i.id === id);
    if (index === -1) return false;
    data.items.splice(index, 1);
    writeDb(data);

    // Async Firestore mirror
    deleteDoc(doc(firestore, 'items', id)).catch(err => {
      console.error(`Failed to sync deleteItem ${id} from Firestore:`, err);
    });

    return true;
  },

  saveItemsBatch: (items: Item[]): void => {
    const data = readDb();
    items.forEach(item => {
      const idx = data.items.findIndex(i => i.id === item.id);
      if (idx !== -1) {
        data.items[idx] = item;
      } else {
        data.items.push(item);
      }
    });
    writeDb(data);

    // Async Firestore mirror
    const batch = writeBatch(firestore);
    items.forEach(item => {
      batch.set(doc(firestore, 'items', item.id), item, { merge: true });
    });
    batch.commit().catch(err => {
      console.error('Failed to sync saveItemsBatch to Firestore:', err);
    });
  },

  replaceItemsForBudget: (budgetId: string, items: Item[]): void => {
    const data = readDb();
    data.items = data.items.filter(i => i.budgetId !== budgetId);
    data.items.push(...items);
    writeDb(data);

    // Async Firestore mirror
    (async () => {
      const batch = writeBatch(firestore);
      const itemsSnap = await getDocs(query(collection(firestore, 'items'), where('budgetId', '==', budgetId)));
      itemsSnap.docs.forEach(docSnap => batch.delete(docSnap.ref));
      items.forEach(item => {
        batch.set(doc(firestore, 'items', item.id), item);
      });
      await batch.commit();
    })().catch(err => {
      console.error(`Failed to sync replaceItemsForBudget for budget ${budgetId} in Firestore:`, err);
    });
  },

  // Goals
  getGoalsByUserId: (userId: string): Goal[] => {
    return readDb().goals.filter(g => g.userId === userId);
  },
  
  createGoal: (goal: Goal): Goal => {
    const data = readDb();
    data.goals.push(goal);
    writeDb(data);

    // Async Firestore mirror
    setDoc(doc(firestore, 'goals', goal.id), goal).catch(err => {
      console.error(`Failed to sync createGoal ${goal.id} to Firestore:`, err);
    });

    return goal;
  },
  
  updateGoal: (id: string, updates: Partial<Goal>): Goal | undefined => {
    const data = readDb();
    const index = data.goals.findIndex(g => g.id === id);
    if (index === -1) return undefined;
    data.goals[index] = { ...data.goals[index], ...updates };
    writeDb(data);

    // Async Firestore mirror
    setDoc(doc(firestore, 'goals', id), updates, { merge: true }).catch(err => {
      console.error(`Failed to sync updateGoal ${id} to Firestore:`, err);
    });

    return data.goals[index];
  },
  
  deleteGoal: (id: string): boolean => {
    const data = readDb();
    const index = data.goals.findIndex(g => g.id === id);
    if (index === -1) return false;
    data.goals.splice(index, 1);
    writeDb(data);

    // Async Firestore mirror
    deleteDoc(doc(firestore, 'goals', id)).catch(err => {
      console.error(`Failed to sync deleteGoal ${id} from Firestore:`, err);
    });

    return true;
  },

  // Policies
  getPoliciesByUserId: (userId: string): Policy[] => {
    const dbData = readDb();
    return (dbData.policies || []).filter(p => p.userId === userId);
  },

  getPolicyById: (id: string): Policy | undefined => {
    const dbData = readDb();
    return (dbData.policies || []).find(p => p.id === id);
  },

  createPolicy: (policy: Policy): Policy => {
    const data = readDb();
    if (!data.policies) data.policies = [];
    data.policies.push(policy);
    writeDb(data);

    // Async Firestore mirror
    setDoc(doc(firestore, 'policies', policy.id), policy).catch(err => {
      console.error(`Failed to sync createPolicy ${policy.id} to Firestore:`, err);
    });

    return policy;
  },

  updatePolicy: (id: string, updates: Partial<Policy>): Policy | undefined => {
    const data = readDb();
    if (!data.policies) data.policies = [];
    const index = data.policies.findIndex(p => p.id === id);
    if (index === -1) return undefined;
    data.policies[index] = { ...data.policies[index], ...updates, updatedAt: new Date().toISOString() };
    writeDb(data);

    // Async Firestore mirror
    setDoc(doc(firestore, 'policies', id), updates, { merge: true }).catch(err => {
      console.error(`Failed to sync updatePolicy ${id} to Firestore:`, err);
    });

    return data.policies[index];
  },

  deletePolicy: (id: string): boolean => {
    const data = readDb();
    if (!data.policies) data.policies = [];
    const index = data.policies.findIndex(p => p.id === id);
    if (index === -1) return false;
    data.policies.splice(index, 1);
    writeDb(data);

    // Async Firestore mirror
    deleteDoc(doc(firestore, 'policies', id)).catch(err => {
      console.error(`Failed to sync deletePolicy ${id} from Firestore:`, err);
    });

    return true;
  }
};
