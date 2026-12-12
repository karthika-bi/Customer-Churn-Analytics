// ======================================
// CHART VARIABLES
// ======================================

let predictionChart = null;
let riskChart = null;


// ======================================
// CREATE OR UPDATE DASHBOARD CHARTS
// ======================================

function updateDashboardCharts(records) {

    const churnCount = records.filter(
        record => record.prediction === "Yes"
    ).length;

    const stayCount = records.filter(
        record => record.prediction === "No"
    ).length;

    const highRiskCount = records.filter(
        record => record.churn_risk === "High"
    ).length;

    const lowRiskCount = records.filter(
        record => record.churn_risk === "Low"
    ).length;


    // Prediction Distribution Chart

    const predictionCanvas = document.getElementById("predictionChart");

    if (predictionChart) {
        predictionChart.destroy();
    }

    predictionChart = new Chart(predictionCanvas, {
        type: "doughnut",

        data: {
            labels: ["Predicted Churn", "Predicted Stay"],

            datasets: [{
                data: [churnCount, stayCount],
                backgroundColor: ["#ef4444", "#22c55e"],
                borderWidth: 1
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: true
        }
    });


    // Risk Distribution Chart

    const riskCanvas = document.getElementById("riskChart");

    if (riskChart) {
        riskChart.destroy();
    }

    riskChart = new Chart(riskCanvas, {
        type: "bar",

        data: {
            labels: ["High Risk", "Low Risk"],

            datasets: [{
                label: "Number of Predictions",
                data: [highRiskCount, lowRiskCount],
                backgroundColor: ["#f97316", "#3b82f6"]
            }]
        },

        options: {
            responsive: true,

            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    }
                }
            }
        }
    });

}
const form = document.getElementById("churnForm");
const resultDiv = document.getElementById("result");

// ======================================
// 1. PREDICTION FORM SUBMISSION
// ======================================

form.addEventListener("submit", async function (event) {

    event.preventDefault();

    const submitButton = form.querySelector("button");

    submitButton.disabled = true;
    submitButton.textContent = "Predicting...";

    resultDiv.className = "result hidden";

    // Collect form data
    const formData = new FormData(form);
    const customerData = Object.fromEntries(formData.entries());

    // Convert numerical fields
    customerData.SeniorCitizen = Number(customerData.SeniorCitizen);
    customerData.tenure = Number(customerData.tenure);
    customerData.MonthlyCharges = Number(customerData.MonthlyCharges);
    customerData.TotalCharges = Number(customerData.TotalCharges);

    console.log("DATA SENT TO API:", customerData);

    try {

        // Send request to FastAPI
        const response = await fetch(
            "http://127.0.0.1:8000/predict",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(customerData)
            }
        );

        const data = await response.json();

        console.log("API RESPONSE:", data);

        if (!response.ok) {
            throw new Error(
                data.detail
                    ? JSON.stringify(data.detail)
                    : "Prediction request failed"
            );
        }

        // Display prediction
        const isChurn = data.customer_churn_prediction === "Yes";

        resultDiv.className = isChurn
            ? "result warning"
            : "result success";

        resultDiv.innerHTML = `
            <h2>Prediction Result</h2>

            <p>
                <strong>Churn Prediction:</strong>
                ${data.customer_churn_prediction}
            </p>

            <p>
                <strong>Churn Probability:</strong>
                ${data.churn_probability}%
            </p>

            <p>
                <strong>Churn Risk:</strong>
                ${data.churn_risk}
            </p>

            <p>${data.message}</p>
        `;

        // Refresh history after successful prediction
        await loadPredictionHistory();

    } catch (error) {

        resultDiv.className = "result error";
        resultDiv.textContent = "Error: " + error.message;

    } finally {

        submitButton.disabled = false;
        submitButton.textContent = "Predict Churn";

    }

});


// ======================================
// 2. LOAD PREDICTION HISTORY
// ======================================

async function loadPredictionHistory() {

    const tableBody = document.getElementById("history-table-body");
    const historyCount = document.getElementById("history-count");

    try {

        const response = await fetch(
            "http://127.0.0.1:8000/history"
        );

        if (!response.ok) {
            throw new Error("Unable to load prediction history");
        }

        const data = await response.json();

const records = data.prediction_history;
updateDashboardCharts(records);

// Calculate dashboard statistics
const totalPredictions = records.length;

const churnCount = records.filter(
    record => record.prediction === "Yes"
).length;

const stayCount = records.filter(
    record => record.prediction === "No"
).length;

const highRiskCount = records.filter(
    record => record.churn_risk === "High"
).length;

// Update dashboard cards
document.getElementById("total-predictions").textContent =
    totalPredictions;

document.getElementById("churn-count").textContent =
    churnCount;

document.getElementById("stay-count").textContent =
    stayCount;

document.getElementById("high-risk-count").textContent =
    highRiskCount;

// Update history count
historyCount.textContent =
    `Total Predictions: ${totalPredictions}`;

        tableBody.innerHTML = "";

        if (data.prediction_history.length === 0) {

            tableBody.innerHTML = `
                <tr>
                    <td colspan="7">No prediction records found.</td>
                </tr>
            `;

            return;
        }

        data.prediction_history.forEach(record => {

            const row = document.createElement("tr");

            row.innerHTML = `
                <td>${record.prediction_id}</td>
                <td>${record.prediction}</td>
                <td>${record.churn_probability}%</td>
                <td>${record.churn_risk}</td>
                <td>${record.contract ?? "-"}</td>
                <td>${record.tenure ?? "-"}</td>
                <td>${new Date(record.predicted_at).toLocaleString()}</td>
            `;

            tableBody.appendChild(row);

        });

    } catch (error) {

        console.error("History Error:", error);

        historyCount.textContent =
            "Unable to load prediction history.";

        tableBody.innerHTML = `
            <tr>
                <td colspan="7">Error loading records.</td>
            </tr>
        `;

    }

}


// ======================================
// 3. REFRESH HISTORY BUTTON
// ======================================

const refreshButton = document.getElementById("refresh-history");

if (refreshButton) {

    refreshButton.addEventListener("click", loadPredictionHistory);

}


// ======================================
// 4. LOAD HISTORY WHEN WEBSITE OPENS
// ======================================

document.addEventListener("DOMContentLoaded", loadPredictionHistory);
