
from fastapi import FastAPI
from pydantic import BaseModel
import pandas as pd
import joblib
from pathlib import Path
from fastapi.middleware.cors import CORSMiddleware
import json
from sqlalchemy import text
from api.database import engine


# --------------------------------
# 1. Create FastAPI application
# --------------------------------

app = FastAPI(
    title="Customer Churn Prediction API",
    description="Predict telecom customer churn using XGBoost",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------
# 2. Load trained ML model
# --------------------------------

MODEL_PATH = (
    Path(__file__).resolve().parent.parent
    / "models"
    / "churn_model.pkl"
)

model_bundle = joblib.load(MODEL_PATH)

xgb_model = model_bundle["model"]
preprocessor = model_bundle["preprocessor"]
feature_columns = model_bundle["feature_columns"]


# --------------------------------
# 3. Customer input structure
# --------------------------------

class Customer(BaseModel):
    gender: str
    SeniorCitizen: int
    Partner: str
    Dependents: str
    tenure: int
    PhoneService: str
    MultipleLines: str
    InternetService: str
    OnlineSecurity: str
    OnlineBackup: str
    DeviceProtection: str
    TechSupport: str
    StreamingTV: str
    StreamingMovies: str
    Contract: str
    PaperlessBilling: str
    PaymentMethod: str
    MonthlyCharges: float
    TotalCharges: float


# --------------------------------
# 4. Save prediction to MySQL
# --------------------------------

def save_prediction(customer_data, prediction, probability, risk):

    query = text("""
        INSERT INTO prediction_history (
            prediction,
            churn_probability,
            churn_risk,
            contract,
            tenure,
            monthly_charges,
            total_charges,
            customer_data
        )
        VALUES (
            :prediction,
            :probability,
            :risk,
            :contract,
            :tenure,
            :monthly_charges,
            :total_charges,
            :customer_data
        )
    """)

    values = {
        "prediction": prediction,
        "probability": round(probability * 100, 2),
        "risk": risk,
        "contract": customer_data["Contract"],
        "tenure": customer_data["tenure"],
        "monthly_charges": customer_data["MonthlyCharges"],
        "total_charges": customer_data["TotalCharges"],
        "customer_data": json.dumps(customer_data)
    }

    with engine.begin() as connection:
        connection.execute(query, values)


# --------------------------------
# 5. Homepage
# --------------------------------

@app.get("/")
def home():
    return {
        "message": "Customer Churn Prediction API is running!"
    }


# --------------------------------
# 6. Health check
# --------------------------------

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "model_loaded": True
    }


# --------------------------------
# 7. Customer churn prediction
# --------------------------------

@app.post("/predict")
def predict_churn(customer: Customer):

    # Convert input into dictionary
    customer_dict = customer.model_dump()

    # Convert customer details into DataFrame
    customer_data = pd.DataFrame([customer_dict])

    # Maintain the same feature order used during training
    customer_data = customer_data[feature_columns]

    # Preprocess customer data
    processed_data = preprocessor.transform(customer_data)

    # Predict churn
    prediction = int(xgb_model.predict(processed_data)[0])

    # Calculate churn probability
    probability = float(
        xgb_model.predict_proba(processed_data)[0][1]
    )

    # Convert prediction into Yes/No
    churn_status = "Yes" if prediction == 1 else "No"

    # Calculate churn risk
    risk = "High" if probability >= 0.5 else "Low"

    # Save prediction to MySQL
    save_prediction(
        customer_data=customer_dict,
        prediction=churn_status,
        probability=probability,
        risk=risk
    )

    # Return prediction result
    return {
        "customer_churn_prediction": churn_status,
        "churn_probability": round(probability * 100, 2),
        "churn_risk": risk,
        "message": (
            "Customer is likely to churn"
            if prediction == 1
            else "Customer is likely to stay"
        )
    }
@app.get("/history")
def get_prediction_history():

    query = text("""
        SELECT
            prediction_id,
            prediction,
            churn_probability,
            churn_risk,
            contract,
            tenure,
            monthly_charges,
            total_charges,
            predicted_at
        FROM prediction_history
        ORDER BY prediction_id DESC
    """)

    with engine.connect() as connection:
        result = connection.execute(query)
        records = result.mappings().all()

    history = []

    for record in records:
        history.append({
            "prediction_id": record["prediction_id"],
            "prediction": record["prediction"],
            "churn_probability": float(record["churn_probability"]),
            "churn_risk": record["churn_risk"],
            "contract": record["contract"],
            "tenure": record["tenure"],
            "monthly_charges": float(record["monthly_charges"]),
            "total_charges": float(record["total_charges"]),
            "predicted_at": record["predicted_at"].isoformat()
        })

    return {
        "total_records": len(history),
        "prediction_history": history
    }