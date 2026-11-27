"""Exploratory Data Analysis: generates the 5 required PNG charts in charts/."""

from __future__ import annotations

from pathlib import Path

import matplotlib.pyplot as plt
import pandas as pd
import seaborn as sns

from features import FEATURES

sns.set_theme(style="whitegrid", palette="muted")

BASE_DIR = Path(__file__).parent
CLEAN_DATA_PATH = BASE_DIR / "data" / "clean_data.csv"
CHARTS_DIR = BASE_DIR / "charts"


def generate_eda_charts(data_path: Path = CLEAN_DATA_PATH) -> list[Path]:
    """Generate and save 5 EDA charts from clean_data.csv."""
    if not data_path.exists():
        raise FileNotFoundError(
            f"{data_path} not found. Run `python train_model.py` first."
        )

    CHARTS_DIR.mkdir(parents=True, exist_ok=True)
    df = pd.read_csv(data_path, parse_dates=["date"])
    saved: list[Path] = []

    # 1. Monthly sales per medicine (Line chart)
    monthly = (
        df.assign(year_month=df["date"].dt.to_period("M").dt.to_timestamp())
        .groupby(["year_month", "medicine"], as_index=False)["quantity_sold"]
        .sum()
    )
    fig, ax = plt.subplots(figsize=(10, 5))
    sns.lineplot(data=monthly, x="year_month", y="quantity_sold", hue="medicine", marker="o", ax=ax)
    ax.set_title("Monthly Sales Trend per Medicine")
    ax.set_xlabel("Month")
    ax.set_ylabel("Total Units Sold")
    ax.legend(title="Medicine", bbox_to_anchor=(1.02, 1), loc="upper left")
    fig.tight_layout()
    p1 = CHARTS_DIR / "1_monthly_sales_per_medicine.png"
    fig.savefig(p1, dpi=150)
    plt.close(fig)
    saved.append(p1)

    # 2. Average daily sales by season (Bar chart)
    season_order = ["Winter", "Summer", "Monsoon", "Autumn"]
    seasonal = df.groupby("season", as_index=False)["quantity_sold"].mean()
    fig, ax = plt.subplots(figsize=(8, 4.5))
    sns.barplot(data=seasonal, x="season", y="quantity_sold", order=season_order, ax=ax)
    ax.set_title("Average Daily Sales by Season")
    ax.set_xlabel("Season")
    ax.set_ylabel("Average Units Sold / Day")
    fig.tight_layout()
    p2 = CHARTS_DIR / "2_average_sales_by_season.png"
    fig.savefig(p2, dpi=150)
    plt.close(fig)
    saved.append(p2)

    # 3. Top 5 medicines by total sales (Bar chart)
    top5 = (
        df.groupby("medicine", as_index=False)["quantity_sold"]
        .sum()
        .sort_values("quantity_sold", ascending=False)
        .head(5)
    )
    fig, ax = plt.subplots(figsize=(8, 4.5))
    sns.barplot(data=top5, x="quantity_sold", y="medicine", ax=ax)
    ax.set_title("Top 5 Medicines by Total Sales")
    ax.set_xlabel("Total Units Sold")
    ax.set_ylabel("Medicine")
    fig.tight_layout()
    p3 = CHARTS_DIR / "3_top_5_medicines.png"
    fig.savefig(p3, dpi=150)
    plt.close(fig)
    saved.append(p3)

    # 4. Sales by day of week (Boxplot)
    day_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    df_day = df.assign(day_name=df["day_of_week"].map(lambda i: day_names[int(i)]))
    fig, ax = plt.subplots(figsize=(8, 4.5))
    sns.boxplot(data=df_day, x="day_name", y="quantity_sold", order=day_names, ax=ax)
    ax.set_title("Sales Distribution by Day of Week")
    ax.set_xlabel("Day of Week")
    ax.set_ylabel("Daily Units Sold")
    fig.tight_layout()
    p4 = CHARTS_DIR / "4_sales_by_day_of_week.png"
    fig.savefig(p4, dpi=150)
    plt.close(fig)
    saved.append(p4)

    # 5. Correlation heatmap of features and sales
    corr_cols = FEATURES + ["quantity_sold"]
    corr = df[corr_cols].corr()
    fig, ax = plt.subplots(figsize=(7, 5.5))
    sns.heatmap(corr, annot=True, fmt=".2f", cmap="coolwarm", center=0, ax=ax)
    ax.set_title("Feature Correlation Heatmap")
    fig.tight_layout()
    p5 = CHARTS_DIR / "5_correlation_heatmap.png"
    fig.savefig(p5, dpi=150)
    plt.close(fig)
    saved.append(p5)

    return saved


if __name__ == "__main__":
    paths = generate_eda_charts()
    for p in paths:
        print(f"Saved chart: {p}")
