
import pandas as pd
import duckdb
import os

# 1. Create dummy data
data = [
    {"Symbol": "AAPL", "Date": "2023-01-01", "Close": 150.0},
    {"Symbol": "MSFT", "Date": "2023-01-01", "Close": 250.0},
    {"Symbol": "AAPL", "Date": "2023-01-02", "Close": 155.0},
]
df = pd.DataFrame(data)

# 2. Save as parquet
filename = "test_data.parquet"
try:
    df.to_parquet(filename)
    print(f"Successfully created {filename}")
except Exception as e:
    print(f"Error creating parquet (missing pyarrow?): {e}")
    exit(1)

# 3. Simulate the backend logic
symbol = "AAPL"
try:
    print(f"Querying {filename} for Symbol={symbol}...")
    query = f"SELECT * FROM '{filename}' WHERE Symbol = ?"
    # Use duckdb to query
    result_df = duckdb.sql(query, params=[symbol]).df()
    
    # Convert to dict
    records = result_df.to_dict(orient="records")
    print("Query Results:")
    print(records)
    
    # Assert correctness
    assert len(records) == 2
    assert all(r['Symbol'] == 'AAPL' for r in records)
    print("Verification PASSED!")

except Exception as e:
    print(f"Verification FAILED: {e}")
    exit(1)
finally:
    if os.path.exists(filename):
        os.remove(filename)
