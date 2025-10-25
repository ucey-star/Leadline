# leadline/api/Dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
# If main.py uses "from . import db", uvicorn target must be "api.main:app" and /app must be a package.
# Easiest fix: change the import in main.py to "import db" (see step 2) and use "main:app" here.
CMD ["uvicorn","main:app","--host","0.0.0.0","--port","8000"]