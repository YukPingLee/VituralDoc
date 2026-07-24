from fastapi import FastAPI
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from response import ask_rag

app = FastAPI()

app.add_middleware(CORSMiddleware,
                    allow_origins=["*"],     
                    allow_credentials=True,
                    allow_methods=["*"],
                    allow_headers=["*"],
                    )


class ChatRequest(BaseModel):
    question: str

@app.post("/chat")      # if someone send a POST request to /chat, run the function below

def chat(request: ChatRequest):

    rag_response = ask_rag(request.question)

    return rag_response




