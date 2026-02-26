// =====================================================
// FinGuard AI — Gemini-Powered Expense Tracker
// =====================================================

const GEMINI_API_KEY = "AIzaSyA-HbMhrwGbbCpPqsaWBr4ToqEu6To3hWc";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;

let expenses = JSON.parse(localStorage.getItem("expenses")) || [];
let chartInstance;
let currentChartType = "pie";
let filteredExpenses = [...expenses];
let chatHistory = []; // For multi-turn chat context

const categoryIcons = {
    "Food": "🍔",
    "Travel": "✈️",
    "Shopping": "🛍️",
    "Bills": "🧾",
    "Health": "🏥",
    "Entertainment": "🎬",
    "Others": "📦"
};

// =====================================================
// INIT
// =====================================================
window.onload = function () {
    document.getElementById("loginCard").style.display = "none";
    document.getElementById("dashboard").style.display = "block";

    const savedBudget = localStorage.getItem("budget");
    if (savedBudget) document.getElementById("budget").value = savedBudget;

    const savedUser = localStorage.getItem("username");
    if (savedUser) document.getElementById("headerUser").textContent = "👋 " + savedUser;

    updateUI();
};

function login() {
    const name = document.getElementById("username").value.trim();
    if (!name) { shakeElement("username"); return; }
    localStorage.setItem("username", name);
    document.getElementById("headerUser").textContent = "👋 " + name;
    document.getElementById("loginCard").style.display = "none";
    document.getElementById("dashboard").style.display = "block";
    updateUI();
}

// =====================================================
// EXPENSE CRUD
// =====================================================
function addExpense() {
    let amount = parseFloat(document.getElementById("amount").value);
    let category = document.getElementById("category").value;
    let budget = parseFloat(document.getElementById("budget").value);

    if (!amount || amount <= 0) { shakeElement("amount"); return; }

    let today = new Date();
    expenses.push({
        category,
        amount,
        date: today.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
        month: today.getMonth()
    });

    localStorage.setItem("expenses", JSON.stringify(expenses));
    if (budget && budget > 0) localStorage.setItem("budget", budget);

    filteredExpenses = [...expenses];
    updateUI();

    document.getElementById("amount").value = "";
    document.getElementById("amount").focus();

    const btn = document.getElementById("addExpenseBtn");
    btn.textContent = "✓ Added!";
    btn.style.background = "linear-gradient(135deg, #22c55e, #16a34a)";
    setTimeout(() => {
        btn.textContent = "+ Add Expense";
        btn.style.background = "";
    }, 1200);
}

function filterByMonth() {
    let selectedMonth = document.getElementById("monthFilter").value;
    filteredExpenses = selectedMonth === "all"
        ? [...expenses]
        : expenses.filter(item => item.month == selectedMonth);
    updateUI();
}

function toggleChart() {
    currentChartType = currentChartType === "pie" ? "bar" : "pie";
    updateChart();
}

function deleteExpense(index) {
    let actualIndex = expenses.indexOf(filteredExpenses[index]);
    expenses.splice(actualIndex, 1);
    localStorage.setItem("expenses", JSON.stringify(expenses));
    filterByMonth();
}

function resetData() {
    if (!confirm("Are you sure you want to reset all expenses? This cannot be undone.")) return;
    localStorage.removeItem("expenses");
    localStorage.removeItem("budget");
    expenses = [];
    filteredExpenses = [];
    chatHistory = [];
    document.getElementById("budget").value = "";
    if (chartInstance) { chartInstance.destroy(); chartInstance = null; }
    updateUI();
}

// =====================================================
// UI UPDATES
// =====================================================
function updateUI() {
    updateChart();
    updateTotal();
    generateResult();
    updateTable();
}

function updateChart() {
    const ctx = document.getElementById("chart");
    let categoryTotals = {};
    filteredExpenses.forEach(item => {
        if (!categoryTotals[item.category]) categoryTotals[item.category] = 0;
        categoryTotals[item.category] += item.amount;
    });

    if (chartInstance) chartInstance.destroy();
    if (Object.keys(categoryTotals).length === 0) return;

    chartInstance = new Chart(ctx, {
        type: currentChartType,
        data: {
            labels: Object.keys(categoryTotals),
            datasets: [{
                label: "Expenses (₹)",
                data: Object.values(categoryTotals),
                backgroundColor: [
                    "rgba(99,102,241,0.85)",
                    "rgba(6,182,212,0.85)",
                    "rgba(34,197,94,0.85)",
                    "rgba(245,158,11,0.85)",
                    "rgba(239,68,68,0.85)",
                    "rgba(168,85,247,0.85)",
                    "rgba(236,72,153,0.85)"
                ],
                borderColor: "rgba(255,255,255,0.06)",
                borderWidth: 2,
                borderRadius: currentChartType === "bar" ? 10 : 0,
                hoverOffset: currentChartType === "pie" ? 8 : 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            animation: { duration: 600, easing: "easeInOutQuart" },
            plugins: {
                legend: {
                    labels: {
                        color: "#94a3b8",
                        font: { family: "Inter", size: 12 },
                        padding: 16,
                        usePointStyle: true
                    }
                },
                tooltip: {
                    backgroundColor: "rgba(15,23,42,0.95)",
                    titleColor: "#e2e8f0",
                    bodyColor: "#94a3b8",
                    borderColor: "rgba(99,102,241,0.3)",
                    borderWidth: 1,
                    padding: 12,
                    callbacks: { label: (c) => ` ₹ ${c.parsed.toLocaleString("en-IN")}` }
                }
            },
            scales: currentChartType === "bar" ? {
                y: { ticks: { color: "#64748b", font: { family: "Inter" } }, grid: { color: "rgba(255,255,255,0.05)" }, border: { color: "transparent" } },
                x: { ticks: { color: "#64748b", font: { family: "Inter" } }, grid: { display: false }, border: { color: "transparent" } }
            } : {}
        }
    });
}

function updateTotal() {
    let total = filteredExpenses.reduce((sum, i) => sum + i.amount, 0);
    document.getElementById("totalAmount").innerText = total.toLocaleString("en-IN");
}

function generateResult() {
    let total = filteredExpenses.reduce((sum, i) => sum + i.amount, 0);
    let budget = parseFloat(localStorage.getItem("budget")) || 0;

    const resultEl = document.getElementById("result");
    const healthEl = document.getElementById("healthScore");
    const barWrap = document.getElementById("budgetBarWrap");
    const barFill = document.getElementById("budgetBarFill");
    const barLabel = document.getElementById("budgetBarLabel");

    if (budget && total > budget) {
        resultEl.innerHTML = `⚠ Budget Exceeded by ₹${(total - budget).toLocaleString("en-IN")}`;
        resultEl.style.color = "#f87171";
    } else {
        resultEl.innerHTML = "";
    }

    if (budget > 0) {
        let score = Math.max(((budget - total) / budget) * 100, 0).toFixed(1);
        let msg, chipColor, chipBg, chipBorder;

        if (score >= 80) {
            msg = "💚 Excellent Financial Health";
            chipColor = "#4ade80"; chipBg = "rgba(34,197,94,0.12)"; chipBorder = "rgba(34,197,94,0.25)";
        } else if (score >= 50) {
            msg = "🟡 Moderate Financial Health";
            chipColor = "#fbbf24"; chipBg = "rgba(245,158,11,0.12)"; chipBorder = "rgba(245,158,11,0.25)";
        } else {
            msg = "🔴 Risky Financial Standing";
            chipColor = "#f87171"; chipBg = "rgba(239,68,68,0.12)"; chipBorder = "rgba(239,68,68,0.25)";
        }

        healthEl.textContent = `${msg} (${score}%)`;
        healthEl.style.color = chipColor;
        healthEl.style.background = chipBg;
        healthEl.style.borderColor = chipBorder;

        const pct = Math.min((total / budget) * 100, 100);
        barWrap.style.display = "block";
        barFill.style.width = pct + "%";
        barFill.style.background = pct >= 100 ? "#ef4444" : pct >= 70 ? "#f59e0b" : "linear-gradient(90deg, #6366f1, #06b6d4)";
        barLabel.textContent = `₹${total.toLocaleString("en-IN")} of ₹${budget.toLocaleString("en-IN")} budget used`;
    } else {
        healthEl.textContent = "";
        barWrap.style.display = "none";
    }
}

function updateTable() {
    let tableBody = document.getElementById("expenseBody");
    const emptyState = document.getElementById("emptyState");
    const expenseCount = document.getElementById("expenseCount");
    if (!tableBody) return;

    tableBody.innerHTML = "";

    if (filteredExpenses.length === 0) {
        emptyState.style.display = "block";
        tableBody.closest("table").style.display = "none";
        expenseCount.textContent = "0 records";
        return;
    }

    emptyState.style.display = "none";
    tableBody.closest("table").style.display = "table";
    expenseCount.textContent = filteredExpenses.length + (filteredExpenses.length === 1 ? " record" : " records");

    [...filteredExpenses].reverse().forEach((item, ri) => {
        const actualIndex = filteredExpenses.length - 1 - ri;
        const icon = categoryIcons[item.category] || "📦";
        tableBody.innerHTML += `
            <tr>
                <td>${item.date}</td>
                <td><span class="cat-badge">${icon} ${item.category}</span></td>
                <td><strong>₹ ${item.amount.toLocaleString("en-IN")}</strong></td>
                <td><button class="delete-btn" onclick="deleteExpense(${actualIndex})">🗑 Delete</button></td>
            </tr>`;
    });
}

// =====================================================
// PDF REPORT
// =====================================================
function downloadReport() {
    if (filteredExpenses.length === 0) { alert("No expenses to download!"); return; }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    let y = 20;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.setTextColor(99, 102, 241);
    doc.text("FinGuard AI - Expense Report", 20, y);
    y += 8;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(100, 116, 139);
    doc.text("Generated on: " + new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" }), 20, y);
    y += 14;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(30, 41, 59);
    doc.setFillColor(241, 245, 249);
    doc.rect(15, y - 5, 180, 10, "F");
    doc.text("Date", 20, y);
    doc.text("Category", 75, y);
    doc.text("Amount (INR)", 145, y);
    y += 3;

    doc.setDrawColor(99, 102, 241);
    doc.setLineWidth(0.5);
    doc.line(15, y, 195, y);
    y += 8;

    let total = 0;
    filteredExpenses.forEach((item, i) => {
        if (y > 270) { doc.addPage(); y = 20; }
        if (i % 2 === 0) { doc.setFillColor(248, 250, 252); doc.rect(15, y - 4, 180, 8, "F"); }
        doc.setFont("helvetica", "normal");
        doc.setFontSize(11);
        doc.setTextColor(71, 85, 105);
        doc.text(String(item.date), 20, y);
        doc.text(String(item.category), 75, y);
        doc.text("Rs. " + item.amount.toLocaleString("en-IN"), 145, y);
        total += item.amount;
        y += 10;
    });

    y += 5;
    doc.setDrawColor(99, 102, 241);
    doc.line(15, y, 195, y);
    y += 10;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(99, 102, 241);
    doc.text("Total Expense: Rs. " + total.toLocaleString("en-IN"), 20, y);
    doc.save("FinGuard_AI_Expense_Report.pdf");
}

// =====================================================
// GEMINI AI HELPERS
// =====================================================

/** Build a financial context summary string for Gemini */
function buildFinanceContext() {
    const total = filteredExpenses.reduce((s, i) => s + i.amount, 0);
    const budget = parseFloat(localStorage.getItem("budget")) || 0;
    const userName = localStorage.getItem("username") || "the user";

    const categoryTotals = {};
    filteredExpenses.forEach(i => {
        if (!categoryTotals[i.category]) categoryTotals[i.category] = 0;
        categoryTotals[i.category] += i.amount;
    });

    const categoryBreakdown = Object.entries(categoryTotals)
        .sort((a, b) => b[1] - a[1])
        .map(([cat, amt]) => `- ${cat}: ₹${amt.toLocaleString("en-IN")}`)
        .join("\n");

    return `
User's name: ${userName}
Total expenses: ₹${total.toLocaleString("en-IN")}
Monthly budget: ${budget > 0 ? "₹" + budget.toLocaleString("en-IN") : "Not set"}
Budget status: ${budget > 0 ? (total > budget ? "EXCEEDED by ₹" + (total - budget).toLocaleString("en-IN") : "Under budget by ₹" + (budget - total).toLocaleString("en-IN")) : "No budget set"}
Number of transactions: ${filteredExpenses.length}
Category breakdown:
${categoryBreakdown || "No expenses recorded"}
`.trim();
}

/** Call AI via custom backend proxy */
async function callGemini(prompt) {
    const res = await fetch("https://multi-ai-chatbot-backend.onrender.com/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            message: prompt,
            model: "gemini"
        })
    });

    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `API error ${res.status}`);
    }

    const data = await res.json();

    if (!data.success) {
        throw new Error(data.error || "Backend returned an unsuccessful response.");
    }

    return data.response || "No response received.";
}

// =====================================================
// AI CHAT (Floating Panel)
// =====================================================
let chatOpen = false;

function toggleChat() {
    chatOpen = !chatOpen;
    const panel = document.getElementById("aiChatPanel");
    const overlay = document.getElementById("aiChatOverlay");
    const fab = document.getElementById("aiFab");

    panel.classList.toggle("open", chatOpen);
    overlay.classList.toggle("open", chatOpen);
    fab.classList.toggle("hidden", chatOpen);
}

function closeChatIfOutside(e) {
    if (e.target === document.getElementById("aiChatOverlay")) toggleChat();
}

async function sendChat() {
    const input = document.getElementById("chatInput");
    const msg = input.value.trim();
    if (!msg) return;

    input.value = "";
    hideSuggestions();
    appendUserMessage(msg);

    const typingId = appendTyping();
    document.getElementById("aiSendBtn").disabled = true;

    try {
        const finCtx = buildFinanceContext();
        const systemPrompt = `You are FinGuard AI, a smart personal finance assistant embedded inside the FinGuard expense tracking app. 
You have access to the user's real expense data. Be friendly, concise, and give actionable financial advice. 
Use Indian Rupee (₹) for currency. Keep responses short and well-formatted with emojis where appropriate.
Do not use markdown headers (##). Use plain readable text.

Here is the user's current financial data:
${finCtx}

User question: ${msg}`;

        chatHistory.push({ role: "user", text: msg });
        const reply = await callGemini(systemPrompt);
        chatHistory.push({ role: "assistant", text: reply });

        removeTyping(typingId);
        appendBotMessage(reply);
    } catch (err) {
        removeTyping(typingId);
        appendBotMessage("⚠️ Sorry, I couldn't connect to Gemini AI right now. Please check your internet connection and try again.");
        console.error("Gemini error:", err);
    }

    document.getElementById("aiSendBtn").disabled = false;
}

function sendSuggestion(btn) {
    document.getElementById("chatInput").value = btn.textContent;
    sendChat();
}

function hideSuggestions() {
    const sug = document.getElementById("aiSuggestions");
    if (sug) sug.style.display = "none";
}

function appendUserMessage(text) {
    const msgs = document.getElementById("aiChatMessages");
    msgs.insertAdjacentHTML("beforeend", `
        <div class="ai-msg ai-msg-user">
            <div class="ai-msg-bubble">${escapeHtml(text)}</div>
        </div>`);
    msgs.scrollTop = msgs.scrollHeight;
}

function appendBotMessage(text) {
    const msgs = document.getElementById("aiChatMessages");
    // Convert line breaks and basic formatting
    const formatted = escapeHtml(text)
        .replace(/\n{2,}/g, "</p><p>")
        .replace(/\n/g, "<br>");
    msgs.insertAdjacentHTML("beforeend", `
        <div class="ai-msg ai-msg-bot">
            <div class="ai-msg-avatar">✦</div>
            <div class="ai-msg-bubble"><p>${formatted}</p></div>
        </div>`);
    msgs.scrollTop = msgs.scrollHeight;
}

function appendTyping() {
    const id = "typing_" + Date.now();
    const msgs = document.getElementById("aiChatMessages");
    msgs.insertAdjacentHTML("beforeend", `
        <div class="ai-msg ai-msg-bot ai-msg-typing" id="${id}">
            <div class="ai-msg-avatar">✦</div>
            <div class="ai-msg-bubble">
                <div class="dot"></div><div class="dot"></div><div class="dot"></div>
            </div>
        </div>`);
    msgs.scrollTop = msgs.scrollHeight;
    return id;
}

function removeTyping(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
}

// =====================================================
// AI INSIGHTS PANEL (Full Analysis)
// =====================================================
async function generateInsights() {
    if (filteredExpenses.length === 0) {
        alert("Add some expenses first to get AI insights!");
        return;
    }

    const panel = document.getElementById("aiInsightsPanel");
    const body = document.getElementById("aiInsightsBody");

    panel.style.display = "block";
    body.innerHTML = `<div class="ai-typing"><span></span><span></span><span></span></div>
                      <p style="color:#64748b;font-size:0.8rem;margin-top:8px">Gemini is analysing your finances...</p>`;

    panel.scrollIntoView({ behavior: "smooth", block: "start" });

    const insightsBtn = document.getElementById("insightsTriggerBtn");
    insightsBtn.disabled = true;
    insightsBtn.textContent = "Analysing...";

    try {
        const finCtx = buildFinanceContext();
        const prompt = `You are FinGuard AI, a sharp personal finance advisor. Analyse the following expense data and provide a detailed, friendly financial report.

${finCtx}

Please provide:
1. 📊 Spending Summary – a brief overview of the current financial state
2. 🔍 Key Observations – 2-3 notable patterns you see
3. ⚠️ Warnings – any areas of concern (overspending, budget issues)
4. 💡 Top 3 Saving Tips – specific, actionable advice based on the actual data
5. 🎯 Goal for next month – one concrete financial goal to aim for

Keep it concise, friendly, and use ₹ for currency. Add helpful emojis. Do NOT use markdown ## headers. Use plain readable text with line breaks.`;

        const reply = await callGemini(prompt);
        body.innerHTML = formatInsightsText(reply);
    } catch (err) {
        body.innerHTML = "⚠️ Could not fetch AI insights. Please check your connection and try again.";
        console.error("Gemini error:", err);
    }

    insightsBtn.disabled = false;
    insightsBtn.innerHTML = `<span class="ai-spark">✦</span> AI Insights`;
}

function closeInsights() {
    document.getElementById("aiInsightsPanel").style.display = "none";
}

function formatInsightsText(text) {
    const escaped = escapeHtml(text);
    return escaped
        .replace(/\n{2,}/g, "</p><p style='margin-top:10px'>")
        .replace(/\n/g, "<br>")
        .replace(/^/, "<p>")
        .replace(/$/, "</p>");
}

// =====================================================
// AI QUICK TIP (Summary Card)
// =====================================================
async function getQuickTip() {
    const tipBox = document.getElementById("aiTipBox");
    const tipBtn = document.getElementById("aiTipBtn");

    if (filteredExpenses.length === 0) {
        tipBox.style.display = "block";
        tipBox.innerHTML = "💡 Add some expenses first and I'll give you personalised AI tips!";
        return;
    }

    tipBtn.disabled = true;
    tipBtn.innerHTML = `<span class="ai-spark">✦</span> Thinking...`;
    tipBox.style.display = "block";
    tipBox.innerHTML = `<span style="color:#64748b">Gemini is thinking...</span>`;

    try {
        const finCtx = buildFinanceContext();
        const prompt = `Based on this financial data:
${finCtx}

Give ONE short, impactful money-saving tip (2-3 sentences max) that is specific to this person's actual spending pattern. Make it friendly, practical, and start with an emoji. Use ₹ for currency. No markdown formatting.`;

        const reply = await callGemini(prompt);
        tipBox.innerHTML = escapeHtml(reply).replace(/\n/g, "<br>");
    } catch (err) {
        tipBox.innerHTML = "⚠️ Couldn't connect to AI right now. Try again shortly!";
    }

    tipBtn.disabled = false;
    tipBtn.innerHTML = `<span class="ai-spark">✦</span> Get AI Tip`;
}

// =====================================================
// UTILS
// =====================================================
function escapeHtml(str) {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function shakeElement(id) {
    const el = document.getElementById(id);
    el.style.outline = "2px solid #ef4444";
    el.style.animation = "shake 0.3s ease";
    setTimeout(() => { el.style.outline = ""; el.style.animation = ""; }, 600);
}

// Inject shake keyframes
const styleTag = document.createElement("style");
styleTag.textContent = `
@keyframes shake {
    0%, 100% { transform: translateX(0); }
    20% { transform: translateX(-6px); }
    40% { transform: translateX(6px); }
    60% { transform: translateX(-4px); }
    80% { transform: translateX(4px); }
}`;
document.head.appendChild(styleTag);
