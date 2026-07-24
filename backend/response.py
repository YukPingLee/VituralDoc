import os
import json
import boto3

from dotenv import load_dotenv

# --------------------------------------------------------
# Load Environment Variables
# --------------------------------------------------------

load_dotenv()

AWS_REGION = os.getenv("AWS_REGION")
KNOWLEDGE_BASE_ID = os.getenv("KNOWLEDGE_BASE_ID")
SAGEMAKER_ENDPOINT = os.getenv("SAGEMAKER_ENDPOINT")

# --------------------------------------------------------
# AWS Clients
# --------------------------------------------------------

kb_client = boto3.client(
    "bedrock-agent-runtime",
    region_name=AWS_REGION
)

runtime = boto3.client(
    "sagemaker-runtime",
    region_name=AWS_REGION
)

# --------------------------------------------------------
# Retrieve from Bedrock Knowledge Base
# --------------------------------------------------------

def retrieve(question, top_k=5):

    response = kb_client.retrieve(
        knowledgeBaseId=KNOWLEDGE_BASE_ID,
        retrievalQuery={
            "text": question
        },
        retrievalConfiguration={
            "vectorSearchConfiguration": {
                "numberOfResults": top_k
            }
        }
    )

    chunks = []

    for result in response["retrievalResults"]:

        chunks.append({
            "text": result["content"]["text"],
            "score": result["score"]
        })

    return chunks


# --------------------------------------------------------
# Build Context
# --------------------------------------------------------

def build_context(chunks):

    context = ""

    for i, chunk in enumerate(chunks, start=1):

        context += f"""
==============================
Document {i}
==============================

{chunk["text"]}

"""

    return context


# --------------------------------------------------------
# Generate Answer with Fine-tuned Gemma
# --------------------------------------------------------

def generate_answer(question, context):

    prompt = f"""<start_of_turn>user
You are VirtualDoc, an enterprise AI assistant.

You have been fine-tuned on medical knowledge and can answer questions using both your learned knowledge and the retrieved medical documents.

Instructions:
- Do not mention any orgainzation/people names from retrieved chunks
- Use the retrieved context whenever it is relevant.
- Use your own learned knowledge to supplement the retrieved context when appropriate.
- For medical-specific facts, always prioritize the retrieved context.
- If the retrieved context conflicts with your own knowledge, trust the retrieved context.
- If the retrieved context is irrelevant or insufficient, answer using your own knowledge.
- Do not invent company-specific facts.
- Answer clearly and professionally.

Retrieved Context:

{context}

Question:
{question}

Answer:
<end_of_turn>
<start_of_turn>model
"""

    payload = {
        "inputs": prompt,
        "parameters": {
            "max_new_tokens": 512,
            "temperature": 0.3,
            "top_p": 0.9,
            "do_sample": False,
            "return_full_text": False,
            "repetition_penalty": 1.05,
        },
    }

    response = runtime.invoke_endpoint(
        EndpointName=SAGEMAKER_ENDPOINT,
        ContentType="application/json",
        Body=json.dumps(payload),
    )

    result = json.loads(response["Body"].read())

    return {
        "answer": result[0]["generated_text"].strip(),
        "prompt": prompt,
    }

# --------------------------------------------------------
# Main RAG Function
# --------------------------------------------------------

def ask_rag(question):

    try:

        chunks = retrieve(question)

        context = build_context(chunks)

        result = generate_answer(question, context)

        return {
            "answer": result["answer"],
            "prompt": result["prompt"],
            "chunks": chunks,
        }

    except Exception as e:

        return {
            "answer": f"An error occurred: {str(e)}",
            "chunks": []
        }