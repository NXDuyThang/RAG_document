import sys
import json
import traceback
import warnings
warnings.filterwarnings("ignore")

def aligned_grid(table):
    """Recover a single-column lattice only with independent header and cell coordinates."""
    if len(table.cols) != 1 or len(table.rows) < 2:
        return None
    left, bottom, right, top = table._bbox
    lines = [line for line in getattr(table, "textlines", [])
             if line.x0 >= left - 1 and line.x1 <= right + 1 and line.get_text().strip()]
    headers = sorted((line for line in lines if 0 <= line.y0 - top <= 16), key=lambda l: l.x0)
    if len(headers) < 2 or headers[0].x0 - left > 12 or any(
        abs(h.y0 - headers[0].y0) > 2 or (i and headers[i-1].x1 >= h.x0)
        for i, h in enumerate(headers)
    ):
        return None
    grid = [[h.get_text().strip() for h in headers]]
    for (upper, lower), original in zip(table.rows, table.data):
        cells = [[] for _ in headers]
        for line in sorted(lines, key=lambda l: -l.y0):
            if not lower <= (line.y0 + line.y1) / 2 < upper:
                continue
            matches = [i for i, h in enumerate(headers) if abs(line.x0 - h.x0) <= 2]
            if len(matches) != 1:
                return None
            cells[matches[0]].append(line.get_text().strip())
        row = [" ".join(cell) for cell in cells]
        if not all(row) or sorted(" ".join(row).split()) != sorted(original[0].split()):
            return None
        grid.append(row)
    return grid, (left, bottom, right, max(h.y1 for h in headers))


def extract_tables(pdf_path):
    try:
        import camelot
    except ImportError:
        print(json.dumps({"error": "Camelot library is not installed. Please run: pip install 'camelot-py[cv]' tabulate"}))
        return

    try:
        # We use flavor='lattice' for explicit grid tables (like Excel/Word exports).
        # We also enable 'line_scale' configuration if needed, but default is usually fine.
        tables = camelot.read_pdf(pdf_path, pages='all', flavor='lattice')
        
        result = []
        for i, table in enumerate(tables):
            # table.df is a pandas DataFrame
            data = table.data # 2D array of strings
            
            # The bounding box is given as (x1, y1, x2, y2) in PDF points
            # Camelot coordinate origin is bottom-left, y goes up.
            x1, y1, x2, y2 = table._bbox
            
            # Find which page it's on
            page = table.page
            recovered = aligned_grid(table)
            if recovered:
                data, (x1, y1, x2, y2) = recovered
            
            result.append({
                "index": i,
                "page": page,
                "bbox": [x1, y1, x2, y2],
                "data": data
            })
            
        print(json.dumps({"success": True, "tables": result}))
        
    except Exception as e:
        error_msg = str(e)
        if "ghostscript" in error_msg.lower():
            error_msg = "Ghostscript is not installed or not in PATH. Please install Ghostscript."
        print(json.dumps({"error": error_msg, "traceback": traceback.format_exc()}))

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No PDF path provided"}))
        sys.exit(1)
        
    pdf_path = sys.argv[1]
    extract_tables(pdf_path)
