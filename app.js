import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const config = window.FINANCERTO_CONFIG ?? {};
const authView = document.querySelector("#auth-view");
const appView = document.querySelector("#app-view");
const authForm = document.querySelector("#auth-form");
const authStatus = document.querySelector("#auth-status");
const authSwitch = document.querySelector("#auth-switch");
const authSwitchLabel = document.querySelector("#auth-switch-label");
const authSubmit = document.querySelector("#auth-submit");
const expenseDialog = document.querySelector("#expense-dialog");
const expenseForm = document.querySelector("#expense-form");
const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const categories = {
  food: { label: "Alimentação", icon: "F" },
  transport: { label: "Transporte", icon: "T" },
  home: { label: "Casa", icon: "C" },
  health: { label: "Saúde", icon: "S" },
  leisure: { label: "Lazer", icon: "L" },
  bills: { label: "Contas", icon: "$" },
  other: { label: "Outros", icon: "…" },
};

let supabase;
let currentUser;
let isSignup = false;
let expenses = [];
let expenseRequestId = 0;
let openExpenseOnLogin =
  new URLSearchParams(window.location.search).get("novo") === "1";

const localDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const selectedMonth = () => document.querySelector("#month-filter").value;

const quickLink = document.querySelector("#quick-link");
if (window.location.protocol === "https:") {
  const url = new URL(window.location.pathname, window.location.origin);
  url.searchParams.set("novo", "1");
  quickLink.value = url.href;
  document.querySelector("#quick-link-setup").hidden = false;
  document.querySelector("#quick-link-unavailable").hidden = true;
}

document.querySelector("#copy-quick-link").addEventListener(
  "click",
  async () => {
    const status = document.querySelector("#quick-link-status");
    if (!navigator.clipboard?.writeText) {
      setStatus(status, "Selecione e copie o link acima manualmente.", "error");
      quickLink.select();
      return;
    }
    try {
      await navigator.clipboard.writeText(quickLink.value);
      setStatus(status, "Link copiado para o Atalho.", "success");
    } catch {
      setStatus(
        status,
        "Não foi possível copiar. Selecione e copie o link acima.",
        "error",
      );
      quickLink.select();
    }
  },
);

const shortcutKey = document.querySelector("#shortcut-key");
const shortcutStatus = document.querySelector("#shortcut-status");
const shortcutCopyStatus = document.querySelector("#shortcut-copy-status");
const shortcutKeySetup = document.querySelector("#shortcut-key-setup");
const shortcutKeyButtons = [
  document.querySelector("#create-shortcut-key"),
  document.querySelector("#revoke-shortcut-key"),
];

if (config.supabaseUrl && config.publishableKey) {
  document.querySelector("#shortcut-url").value =
    `${config.supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/add_shortcut_expense`;
  document.querySelector("#shortcut-apikey").value = config.publishableKey;
}

function clearShortcutKey() {
  shortcutKey.value = "";
  shortcutKeySetup.hidden = true;
}

function setShortcutBusy(busy) {
  shortcutKeyButtons.forEach((button) => {
    button.disabled = busy;
  });
}

shortcutKeyButtons[0].addEventListener("click", async () => {
  if (!supabase || !currentUser) return;
  if (!window.isSecureContext || !window.crypto?.getRandomValues) {
    setStatus(shortcutStatus, "Abra o FinanCerto em HTTPS para criar a chave.", "error");
    return;
  }
  if (!window.confirm("Criar uma nova chave desativa qualquer atalho anterior. Continuar?")) return;

  const userId = currentUser.id;
  clearShortcutKey();
  setShortcutBusy(true);
  setStatus(shortcutStatus, "Criando chave...");
  try {
    const bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    const { error } = await supabase.rpc("set_expense_shortcut_key", { p_key: key });
    if (currentUser?.id !== userId) return;
    if (error) {
      setStatus(shortcutStatus, `Não foi possível criar a chave: ${error.message}`, "error");
      return;
    }
    shortcutKey.value = key;
    shortcutKeySetup.hidden = false;
    setStatus(shortcutStatus, "Chave criada. Copie e guarde no seu atalho.", "success");
  } catch (error) {
    if (currentUser?.id === userId) {
      setStatus(shortcutStatus, `Não foi possível confirmar a criação. A chave anterior pode ter sido desativada; crie outra. ${error.message}`, "error");
    }
  } finally {
    setShortcutBusy(false);
  }
});

shortcutKeyButtons[1].addEventListener("click", async () => {
  if (!supabase || !currentUser) return;
  if (!window.confirm("Revogar a chave e impedir que o atalho salve gastos?")) return;

  const userId = currentUser.id;
  setShortcutBusy(true);
  setStatus(shortcutStatus, "Revogando chave...");
  try {
    const { error } = await supabase.rpc("revoke_expense_shortcut_key");
    if (currentUser?.id !== userId) return;
    if (error) {
      setStatus(shortcutStatus, `Não foi possível revogar a chave: ${error.message}`, "error");
      return;
    }
    clearShortcutKey();
    setStatus(shortcutStatus, "Chave revogada. O atalho não pode mais salvar gastos.", "success");
  } catch (error) {
    if (currentUser?.id === userId) {
      setStatus(shortcutStatus, `Não foi possível revogar a chave: ${error.message}`, "error");
    }
  } finally {
    setShortcutBusy(false);
  }
});

document.querySelectorAll("[data-copy-shortcut]").forEach((button) => {
  button.addEventListener("click", async () => {
    const input = document.getElementById(button.dataset.copyShortcut);
    const status = input === shortcutKey ? shortcutStatus : shortcutCopyStatus;
    if (!input.value) {
      setStatus(status, "O conteúdo para copiar ainda não está disponível.", "error");
      return;
    }
    if (!navigator.clipboard?.writeText) {
      input.select();
      setStatus(status, "Selecione e copie o conteúdo manualmente.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(input.value);
      setStatus(status, "Copiado. Cole no app Atalhos.", "success");
    } catch {
      input.select();
      setStatus(status, "Não foi possível copiar. Selecione e copie manualmente.", "error");
    }
  });
});

const monthRange = (month) => {
  const [year, monthNumber] = month.split("-").map(Number);
  const endYear = monthNumber === 12 ? year + 1 : year;
  const endMonth = monthNumber === 12 ? 1 : monthNumber + 1;
  return {
    start: `${year}-${String(monthNumber).padStart(2, "0")}-01`,
    end: `${endYear}-${String(endMonth).padStart(2, "0")}-01`,
  };
};

function setStatus(element, message, kind = "") {
  element.textContent = message;
  element.classList.toggle("is-error", kind === "error");
  element.classList.toggle("is-success", kind === "success");
}

function setAuthView(user) {
  const userChanged = currentUser?.id !== user?.id;
  currentUser = user;

  if (userChanged) {
    expenseRequestId++;
    expenses = [];
    document.querySelector("#expense-list").replaceChildren();
    document.querySelector("#month-total").textContent = "—";
    document.querySelector("#month-count").textContent = "";
    document.querySelector("#empty-state").hidden = true;
    document.querySelector("#app-status").hidden = true;
    document.querySelector("#user-initial").textContent = "";
    clearShortcutKey();
    setStatus(shortcutStatus, "");
    setStatus(shortcutCopyStatus, "");
    expenseForm.reset();
    setStatus(document.querySelector("#expense-form-status"), "");
    if (expenseDialog.open) expenseDialog.close();
  }

  authView.hidden = Boolean(user);
  appView.hidden = !user;

  if (!user) return;

  document.querySelector("#user-initial").textContent = (user.email || "M")
    .charAt(0).toUpperCase();
  if (openExpenseOnLogin) {
    openExpenseOnLogin = false;
    openExpenseDialog();
  }
  if (userChanged) {
    window.setTimeout(() => {
      if (currentUser?.id === user.id) void loadExpenses();
    }, 0);
  }
}

function openExpenseDialog() {
  if (expenseDialog.open) return;
  expenseForm.reset();
  document.querySelector("#expense-date").value = localDate();
  setStatus(document.querySelector("#expense-form-status"), "");
  expenseDialog.showModal();
  document.querySelector("#expense-description").focus();
}

function renderExpenses() {
  const list = document.querySelector("#expense-list");
  const emptyState = document.querySelector("#empty-state");
  const total = expenses.reduce(
    (sum, expense) => sum + Number(expense.amount),
    0,
  );

  document.querySelector("#month-total").textContent = currency.format(total);
  document.querySelector("#month-count").textContent = expenses.length === 1
    ? "1 gasto registrado"
    : `${expenses.length} gastos registrados`;
  emptyState.hidden = expenses.length > 0;
  list.replaceChildren(...expenses.map((expense) => {
    const category = categories[expense.category] ?? categories.other;
    const row = document.createElement("article");
    row.className = "expense-item";

    const icon = document.createElement("span");
    icon.className = "category-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = category.icon;

    const copy = document.createElement("div");
    copy.className = "expense-copy";
    const description = document.createElement("strong");
    description.textContent = expense.description;
    const details = document.createElement("span");
    details.textContent = `${category.label} · ${
      dateFormatter.format(new Date(`${expense.occurred_on}T00:00:00Z`))
    }`;
    copy.append(description, details);

    const trailing = document.createElement("div");
    trailing.className = "expense-trailing";
    const amount = document.createElement("strong");
    amount.className = "expense-amount";
    amount.textContent = currency.format(Number(expense.amount));
    const remove = document.createElement("button");
    remove.className = "delete-expense";
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Excluir gasto: ${expense.description}`);
    remove.addEventListener("click", () => void deleteExpense(expense));
    trailing.append(amount, remove);

    row.append(icon, copy, trailing);
    return row;
  }));
}

async function loadExpenses() {
  if (!supabase || !currentUser || !selectedMonth()) return;

  const requestId = ++expenseRequestId;
  const status = document.querySelector("#app-status");
  status.hidden = true;
  const { start, end } = monthRange(selectedMonth());
  let result;
  try {
    result = await supabase
      .from("personal_expenses")
      .select("id, description, amount, category, occurred_on")
      .gte("occurred_on", start)
      .lt("occurred_on", end)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false });
  } catch (error) {
    if (requestId !== expenseRequestId) return;
    status.hidden = false;
    setStatus(
      status,
      `Não foi possível carregar seus gastos: ${error.message}`,
      "error",
    );
    return;
  }

  if (requestId !== expenseRequestId) return;
  const { data, error } = result;
  if (error) {
    status.hidden = false;
    setStatus(
      status,
      `Não foi possível carregar seus gastos: ${error.message}`,
      "error",
    );
    return;
  }

  expenses = data ?? [];
  renderExpenses();
}

async function deleteExpense(expense) {
  if (!window.confirm(`Excluir o gasto "${expense.description}"?`)) return;

  let result;
  try {
    result = await supabase
      .from("personal_expenses")
      .delete()
      .eq("id", expense.id);
  } catch (error) {
    const status = document.querySelector("#app-status");
    status.hidden = false;
    setStatus(
      status,
      `Não foi possível excluir o gasto: ${error.message}`,
      "error",
    );
    return;
  }

  const { error } = result;
  if (error) {
    const status = document.querySelector("#app-status");
    status.hidden = false;
    setStatus(
      status,
      `Não foi possível excluir o gasto: ${error.message}`,
      "error",
    );
    return;
  }

  await loadExpenses();
}

function setSignupMode(enabled) {
  isSignup = enabled;
  document.querySelector("#auth-title").textContent = enabled
    ? "Crie sua conta."
    : "Anote. Acompanhe. Pronto.";
  authSubmit.textContent = enabled ? "Criar conta" : "Entrar";
  authSwitchLabel.textContent = enabled
    ? "Já tem uma conta?"
    : "Ainda não tem uma conta?";
  authSwitch.textContent = enabled ? "Entrar" : "Criar conta";
  document.querySelector("#auth-password").autocomplete = enabled
    ? "new-password"
    : "current-password";
  setStatus(authStatus, "");
}

authSwitch.addEventListener("click", () => setSignupMode(!isSignup));

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase || !authForm.reportValidity()) return;

  const formData = new FormData(authForm);
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  authSubmit.disabled = true;
  setStatus(authStatus, isSignup ? "Criando sua conta..." : "Entrando...");

  let result;
  try {
    result = isSignup
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
  } catch (error) {
    authSubmit.disabled = false;
    setStatus(
      authStatus,
      `Não foi possível conectar à sua conta: ${error.message}`,
      "error",
    );
    return;
  }

  authSubmit.disabled = false;
  if (result.error) {
    setStatus(authStatus, result.error.message, "error");
    return;
  }

  if (isSignup && !result.data.session) {
    setSignupMode(false);
    setStatus(
      authStatus,
      "Conta criada. Confira seu e-mail para confirmar o cadastro e depois entre.",
      "success",
    );
    return;
  }

  if (result.data.session?.user) {
    setAuthView(result.data.session.user);
  }
  authForm.reset();
  setStatus(authStatus, "");
});

document.querySelector("#sign-out").addEventListener("click", async () => {
  let result;
  try {
    result = await supabase.auth.signOut();
  } catch (error) {
    const status = document.querySelector("#app-status");
    status.hidden = false;
    setStatus(
      status,
      `Não foi possível sair da conta: ${error.message}`,
      "error",
    );
    return;
  }

  const { error } = result;
  if (error) {
    const status = document.querySelector("#app-status");
    status.hidden = false;
    setStatus(
      status,
      `Não foi possível sair da conta: ${error.message}`,
      "error",
    );
  }
});

document.querySelector("#month-filter").addEventListener(
  "change",
  () => void loadExpenses(),
);
document.querySelector("#refresh-expenses").addEventListener(
  "click",
  () => void loadExpenses(),
);
window.addEventListener("focus", () => void loadExpenses());
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void loadExpenses();
});

document.querySelector("#add-expense").addEventListener("click", () => {
  openExpenseDialog();
});

document.querySelectorAll("[data-open-expense]").forEach((button) => {
  button.addEventListener(
    "click",
    () => document.querySelector("#add-expense").click(),
  );
});

document.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => expenseDialog.close());
});

expenseDialog.addEventListener("click", (event) => {
  if (event.target === expenseDialog) expenseDialog.close();
});

expenseForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser || !expenseForm.reportValidity()) return;

  const formData = new FormData(expenseForm);
  const description = String(formData.get("description") ?? "").trim();
  const amount = Number(formData.get("amount"));
  const category = String(formData.get("category") ?? "");
  const occurredOn = String(formData.get("occurred_on") ?? "");
  const status = document.querySelector("#expense-form-status");
  const saveButton = document.querySelector("#save-expense");

  if (
    !description || !Number.isFinite(amount) || amount <= 0 ||
    !categories[category] || !occurredOn
  ) {
    setStatus(
      status,
      "Confira a descrição, o valor, a categoria e a data.",
      "error",
    );
    return;
  }

  saveButton.disabled = true;
  setStatus(status, "Salvando seu gasto...");
  let result;
  try {
    result = await supabase.from("personal_expenses").insert({
      description,
      amount: amount.toFixed(2),
      category,
      occurred_on: occurredOn,
    });
  } catch (error) {
    saveButton.disabled = false;
    setStatus(
      status,
      `Não foi possível salvar o gasto: ${error.message}`,
      "error",
    );
    return;
  }

  saveButton.disabled = false;
  const { error } = result;

  if (error) {
    setStatus(
      status,
      `Não foi possível salvar o gasto: ${error.message}`,
      "error",
    );
    return;
  }

  expenseDialog.close();
  expenseForm.reset();
  await loadExpenses();
});

document.querySelector("#month-filter").value = localDate().slice(0, 7);

if (!config.supabaseUrl || !config.publishableKey) {
  setStatus(
    authStatus,
    "A conexão com o serviço seguro ainda não foi configurada.",
    "error",
  );
} else {
  supabase = createClient(config.supabaseUrl, config.publishableKey);
  supabase.auth.onAuthStateChange((_event, session) =>
    setAuthView(session?.user)
  );
  supabase.auth.getSession()
    .then(({ data, error }) => {
      if (error) {
        setStatus(
          authStatus,
          `Não foi possível verificar sua sessão: ${error.message}`,
          "error",
        );
        return;
      }
      setAuthView(data.session?.user);
    })
    .catch((error) => {
      setStatus(
        authStatus,
        `Não foi possível verificar sua sessão: ${error.message}`,
        "error",
      );
    });
}
