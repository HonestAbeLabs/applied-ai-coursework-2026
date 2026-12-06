from pathlib import Path
import csv
# Supplemental scalar example: L(w)=(w-3)**2, derivative 2*(w-3).
# This is not a neural network or course training measurement.
w=0.0
rows=[]
for step in range(11):
    rows.append((step,w,(w-3)**2))
    w=w-0.2*2*(w-3)
with Path(__file__).with_name("gradient_demo.csv").open("w",newline="") as f:
    out=csv.writer(f);out.writerow(["step","w","loss"]);out.writerows(rows)
assert rows[-1][2]<rows[0][2]
print(f"11 measured points; final loss={rows[-1][2]:.9f}")
