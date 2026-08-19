import sys
import json
import traceback
import warnings
warnings.filterwarnings("ignore")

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
