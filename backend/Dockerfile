FROM python:3.10-slim

WORKDIR /app

COPY requirements.txt .

RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt


# Copy current folder on your laptop to the current folder inside the container
COPY . .

EXPOSE 8000

# equivalent to this: uvicorn main:app --host 0.0.0.0 --port 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]

#   cd "/Users/yukpinglee/Desktop/VirtualDoc/backend/"

#   docker build -t vituraldoc-backend .

#   docker run -p 8000:8000 virtualdoc-backend

#   http://localhost:8000/docs