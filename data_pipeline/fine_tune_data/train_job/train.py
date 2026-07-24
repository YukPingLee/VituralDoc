import os

os.environ["TOKENIZERS_PARALLELISM"] = "false"
os.environ["PYTORCH_CUDA_ALLOC_CONF"] = "expandable_segments:True"

import torch
from datasets import load_dataset
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig, TrainingArguments
from trl import SFTTrainer

# SageMaker mounts each estimator input channel under /opt/ml/input/data/<channel>;
# "train" holds train.jsonl (from 3_upload_to_s3.ipynb) and "model" holds the base
# model files (from 4_cache_base_model.ipynb), so no Hugging Face access is needed
# inside the training container.
train_file = "/opt/ml/input/data/train/train.jsonl"
base_model_dir = "/opt/ml/input/data/model"
output_dir = "/opt/ml/model"

dataset = load_dataset("json", data_files = {"train": train_file})["train"]

tokenizer = AutoTokenizer.from_pretrained(base_model_dir)

tokenizer.pad_token = tokenizer.eos_token
tokenizer.padding_side = "right"


def formatting_func(example):

    return {"text": tokenizer.apply_chat_template(example["messages"],
                                                tokenize = False,
                                                add_generation_prompt = False,
                                                )}


dataset = dataset.map(formatting_func)

bnb_config = BitsAndBytesConfig(load_in_4bit = True,
                                bnb_4bit_quant_type = "nf4",
                                bnb_4bit_compute_dtype = torch.bfloat16,
                                )

model = AutoModelForCausalLM.from_pretrained(base_model_dir,
                                            quantization_config = bnb_config,
                                            device_map = "auto",
                                            attn_implementation = "eager",
                                            )

print(torch.cuda.get_device_name(0))
print(model.device)

model = prepare_model_for_kbit_training(model)

model.config.use_cache = False
model.gradient_checkpointing_enable()

lora_config = LoraConfig(r = 16,
                        lora_alpha = 32,
                        target_modules = ["q_proj", "k_proj", "v_proj", "o_proj"],
                        lora_dropout = 0.05,
                        bias = "none",
                        task_type = "CAUSAL_LM",
                        )

model = get_peft_model(model, lora_config)
model.print_trainable_parameters()

training_args = TrainingArguments(output_dir = output_dir,
                                per_device_train_batch_size = 1,
                                gradient_accumulation_steps = 16,
                                learning_rate = 2e-4,
                                num_train_epochs = 1,
                                logging_steps = 20,
                                save_strategy = "epoch",
                                evaluation_strategy = "no",
                                save_total_limit = 1,
                                bf16 = True,
                                report_to = "none",
                                )

trainer = SFTTrainer(model = model,
                    args = training_args,
                    train_dataset = dataset,
                    processing_class = tokenizer,
                    )

trainer.train()

trainer.save_model(output_dir)
tokenizer.save_pretrained(output_dir)
