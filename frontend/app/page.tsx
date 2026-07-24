"use client";

import { useEffect, useState } from "react";

type Retrieval = {
  source: string;
  score: number | null;
  text: string;
};

type Message = {
  role: "user" | "assistant";
  content: string;
  retrievals?: Retrieval[];
};

type Conversation = {
  id: number;
  title: string;
  messages: Message[];
};

export default function Home() {
  const API_URL = process.env.NEXT_PUBLIC_API_URL!;

  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [question, setQuestion] = useState("");
  
  const [currentChatId, setCurrentChatId] = useState<number>(1);
  const [conversations, setConversations] = useState<Conversation[]>([
    {
      id: 1,
      title: "New Consultation",
      messages: []
    }
  ]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    const saved = localStorage.getItem("enterprise-chat-history");
    if (saved) {
      try {
        const history = JSON.parse(saved);
        if (history && history.length > 0) {
          setConversations(history);
          setCurrentChatId(history[0].id);
        }
      } catch {
        localStorage.removeItem("enterprise-chat-history");
      }
    }
  }, [mounted]);

  useEffect(() => {
    if (!mounted) return;

    localStorage.setItem(
      "enterprise-chat-history",
      JSON.stringify(conversations)
    );
  }, [mounted, conversations]);

  function createNewChat() {
    const newId = Date.now();
    const chat: Conversation = {
      id: newId,
      title: "New Consultation",
      messages: []
    };

    setConversations(prev => [...prev, chat]);
    setCurrentChatId(newId);
  }

  function deleteConversation(id: number) {
    const updated = conversations.filter(c => c.id !== id);

    if (updated.length === 0) {
      setConversations([
        {
          id: 1,
          title: "New Consultation",
          messages: []
        }
      ]);
      setCurrentChatId(1);
      return;
    }

    setConversations(updated);

    if (currentChatId === id) {
      setCurrentChatId(updated[0].id);
    }
  }

  function clearHistory() {
    localStorage.removeItem("enterprise-chat-history");
    setConversations([
      {
        id: 1,
        title: "New Consultation",
        messages: []
      }
    ]);
    setCurrentChatId(1);
  }

  async function handleSend(forcedQuestion?: string) {
    const textToSend = forcedQuestion || question;
    if (!textToSend.trim()) return;

    const currentQuestion = textToSend;
    const targetChatId = currentChatId;
    setQuestion("");
    setLoading(true);

    setConversations(prev =>
      prev.map(chat => {
        if (chat.id !== targetChatId) return chat;
        return {
          ...chat,
          title: chat.messages.length === 0 ? currentQuestion : chat.title,
          messages: [...chat.messages, { role: "user", content: currentQuestion }]
        };
      })
    );

    try {
      const response = await fetch(`${API_URL}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ question: currentQuestion })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      let assistantMessage = "";
      if (typeof data.answer === "string") {
        assistantMessage = data.answer;
      } else if (data.answer && typeof data.answer === "object") {
        assistantMessage = data.answer.answer ?? JSON.stringify(data.answer, null, 2);
      } else {
        assistantMessage = JSON.stringify(data, null, 2);
      }

      const rawChunks = data.retrievals || data.chunks || data.retrieval || data.source_documents || [];
      
      const normalizedRetrievals: Retrieval[] = Array.isArray(rawChunks)
        ? rawChunks.map((chunk: any) => {
            if (typeof chunk === "string") {
              return { source: "Reference Document", score: null, text: chunk };
            }
            return {
              source: chunk.source || chunk.metadata?.source || chunk.metadata?.file_name || "Verified Context Source",
              score: typeof chunk.score === "number" ? chunk.score : (chunk.similarity ?? chunk.distance ?? null),
              text: chunk.text || chunk.content || chunk.page_content || JSON.stringify(chunk)
            };
          })
        : [];

      setConversations(prev =>
        prev.map(chat => {
          if (chat.id !== targetChatId) return chat;
          return {
            ...chat,
            messages: [
              ...chat.messages,
              {
                role: "assistant",
                content: assistantMessage,
                retrievals: normalizedRetrievals
              }
            ]
          };
        })
      );
    } catch (err) {
      console.error(err);
      setConversations(prev =>
        prev.map(chat => {
          if (chat.id !== targetChatId) return chat;
          return {
            ...chat,
            messages: [
              ...chat.messages,
              { role: "assistant", content: "Server connection interrupted. Please try again later." }
            ]
          };
        })
      );
    } finally {
      setLoading(false);
    }
  }

  if (!mounted) {
    return null;
  }

  const activeChat = conversations.find(c => c.id === currentChatId) || conversations[0];

  return (
    <main className="flex h-screen bg-slate-50 font-sans antialiased text-slate-800">
      
      {/* Sidebar */}
      <div className="w-80 bg-slate-900 text-slate-100 flex flex-col justify-between border-r border-slate-800 shadow-xl">
        <div className="p-4 flex flex-col h-full overflow-hidden">
          {/* Brand */}
          <div className="flex items-center gap-3 px-2 py-3 mb-4 border-b border-slate-800">
            <div className="h-8 w-8 rounded-lg bg-emerald-500 flex items-center justify-center shadow-md">
              <span className="text-white font-bold text-lg">✙</span>
            </div>
            <div>
              <h1 className="font-bold text-base tracking-wide text-white">VirtualDoc</h1>
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold font-mono">Medical Assistant</p>
            </div>
          </div>

          <button
            onClick={createNewChat}
            className="w-full bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 transition text-white font-medium p-2.5 rounded-lg mb-3 flex items-center justify-center gap-2 shadow-sm"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            New Consultation
          </button>

          {/* Chat History List */}
          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 mt-2">
            <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase px-2 mb-2">History Records</p>
            {conversations.map((conversation) => (
              <div
                key={conversation.id}
                className={`group flex items-center rounded-lg transition-all duration-150 ${
                  currentChatId === conversation.id 
                    ? "bg-slate-800 text-white shadow-inner border border-slate-700/50" 
                    : "hover:bg-slate-800/40 text-slate-400 hover:text-slate-200"
                }`}
              >
                <button
                  onClick={() => setCurrentChatId(conversation.id)}
                  className="flex-1 text-left p-2.5 text-sm truncate font-medium flex items-center gap-2.5"
                >
                  <span className={currentChatId === conversation.id ? "text-emerald-400" : "text-slate-600"}>🗁</span>
                  <span className="truncate">{conversation.title}</span>
                </button>
                <button
                  onClick={() => deleteConversation(conversation.id)}
                  className="p-2.5 text-slate-600 hover:text-red-400 transition opacity-0 group-hover:opacity-100 focus:opacity-100"
                  title="Delete Record"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          <button
            onClick={clearHistory}
            className="w-full border border-slate-800 hover:bg-red-950/30 hover:text-red-300 hover:border-red-900/50 p-2 rounded-lg text-xs text-slate-500 transition mt-4"
          >
            Purge History Cache
          </button>
        </div>
      </div>

      {/* Main Workspace Frame */}
      <div className="flex flex-col flex-1 h-full overflow-hidden bg-slate-50">
        
        {/* Header */}
        <div className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shadow-sm z-10">
          <div className="flex items-center gap-3">
            <div className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Session ID: <span className="font-mono text-slate-700">{currentChatId}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full font-medium border border-slate-200">
              Database Online
            </span>
          </div>
        </div>

        {/* Messaging Board Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* Empty Conversation State */}
          {activeChat?.messages.length === 0 && (
            <div className="max-w-2xl mx-auto my-12 text-center space-y-6">
              <div className="h-16 w-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner border border-emerald-100">
                <span className="text-2xl">✙</span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-800">How can I help you today?</h3>
                <p className="text-slate-500 text-sm mt-1 max-w-md mx-auto">
                  Select a common symptom query below or type your own question in the input bar.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 max-w-xl mx-auto text-left">
                {[
                  "I have a headache and a runny nose. What are the most common causes?",
                  "What is the difference between cold and flu symptoms?",
                  "When should I see a doctor for a persistent sore throat and cough?",
                  "What are some safe, over-the-counter remedies for seasonal allergies?"
                ].map((sample, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSend(sample)}
                    className="p-3 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 font-medium transition hover:border-emerald-300 text-left hover:shadow-sm"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Render Active Conversation Log */}
          {activeChat?.messages.map((message, index) => (
            <div
              key={index}
              className={`flex items-start gap-4 max-w-4xl mx-auto ${
                message.role === "user" ? "flex-row-reverse" : "flex-row"
              }`}
            >
              {/* Avatars */}
              <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm border ${
                message.role === "user" 
                  ? "bg-slate-800 border-slate-700 text-white" 
                  : "bg-gradient-to-br from-teal-500 to-emerald-600 border-emerald-400 text-white"
              }`}>
                <span className="text-xs font-bold tracking-tighter">
                  {message.role === "user" ? "MD" : "VD"}
                </span>
              </div>

              {/* Message Capsule Containers */}
              <div className={`flex flex-col max-w-[82%] group`}>
                <div
                  className={`rounded-2xl p-4 shadow-sm border text-sm leading-relaxed ${
                    message.role === "user"
                      ? "bg-slate-800 text-slate-100 border-slate-700"
                      : "bg-white text-slate-800 border-slate-200/80"
                  }`}
                >
                  {message.role === "user" ? (
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  ) : (
                    <div className="space-y-3">
                      {/* Intelligently handles squished raw texts by splitting them visually if explicit returns are absent */}
                      {message.content.split(/(?=\b(?:Antihistamines|Decongestants|Nasal corticosteroids|Leukotriene modifiers|Anti-inflammatory drugs|Drugs|Therapies|Side effects):)/i).map((paragraph, pIdx) => {
                        const trimmed = paragraph.trim();
                        if (!trimmed) return null;
                        
                        const isListItem = /^(?:Antihistamines|Decongestants|Nasal corticosteroids|Leukotriene modifiers|Anti-inflammatory drugs):/i.test(trimmed);
                        
                        return (
                          <p 
                            key={pIdx} 
                            className={`whitespace-pre-wrap text-[13.5px] tracking-wide text-slate-700 ${
                              isListItem ? "pl-3 border-l-2 border-emerald-400 my-2 text-slate-800 font-medium" : ""
                            }`}
                          >
                            {trimmed}
                          </p>
                        );
                      })}
                    </div>
                  )}

                  {/* RAG Verification Citations */}
                  {message.role === "assistant" &&
                    message.retrievals &&
                    message.retrievals.length > 0 && (
                      <details className="mt-4 border-t pt-3 border-slate-200 group/details">
                        <summary className="cursor-pointer font-bold text-xs select-none text-emerald-600 hover:text-emerald-700 flex items-center gap-1.5 uppercase tracking-wider">
                          <span className="transition-transform group-open/details:rotate-90">➔</span>
                          Reference Sources ({message.retrievals.length})
                        </summary>

                        <div className="mt-3 space-y-3 max-h-72 overflow-y-auto pr-1">
                          {message.retrievals.map((chunk, i) => (
                            <div
                              key={i}
                              className="rounded-xl border border-slate-200/60 bg-slate-50/70 p-3.5 text-xs shadow-inner"
                            >
                              <div className="flex items-center justify-between border-b border-slate-200/60 pb-1.5 mb-2">
                                <span className="font-bold text-slate-700 truncate max-w-[70%]">
                                  📄 {chunk.source}
                                </span>
                                <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                                  chunk.score && chunk.score > 0.7 
                                    ? "bg-emerald-100 text-emerald-800 border border-emerald-200/50" 
                                    : "bg-slate-200 text-slate-700"
                                }`}>
                                  Match: {typeof chunk.score === "number" ? (chunk.score * 100).toFixed(1) + "%" : "N/A"}
                                </span>
                              </div>
                              <pre className="whitespace-pre-wrap text-slate-600 font-sans text-[12px] leading-relaxed text-left">
                                {chunk.text}
                              </pre>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                </div>
              </div>
            </div>
          ))}

          {/* Loader */}
          {loading && (
            <div className="flex items-start gap-4 max-w-4xl mx-auto">
              <div className="h-9 w-9 rounded-xl bg-slate-200 border border-slate-300 text-slate-400 flex items-center justify-center shrink-0 animate-pulse">
                ...
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 text-slate-400 text-sm flex items-center gap-3">
                <div className="flex gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-bounce [animation-delay:-0.3s]" />
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-bounce [animation-delay:-0.15s]" />
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-bounce" />
                </div>
                <span className="text-xs font-medium text-slate-500 font-mono tracking-tight">Processing answer...</span>
              </div>
            </div>
          )}
        </div>

        {/* Input Text Form */}
        <div className="p-4 bg-white border-t border-slate-200 shadow-lg shadow-slate-100/50">
          <div className="max-w-4xl mx-auto flex gap-2.5 items-center relative">
            <input
              disabled={loading}
              className="flex-1 border border-slate-300 rounded-xl p-3.5 text-sm bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition shadow-inner disabled:bg-slate-100 disabled:text-slate-400"
              placeholder="Ask a question about your health or symptoms..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleSend();
                }
              }}
            />
            <button
              disabled={loading}
              className="bg-slate-800 hover:bg-slate-700 active:bg-slate-900 transition-all text-white px-6 py-3.5 text-sm font-semibold rounded-xl flex items-center gap-2 shadow group disabled:bg-slate-300 disabled:cursor-not-allowed"
              onClick={() => handleSend()}
            >
              <span>{loading ? "Thinking..." : "Send"}</span>
              {!loading && <span className="text-slate-400 group-hover:translate-x-0.5 transition-transform">➔</span>}
            </button>
          </div>
          <div className="max-w-4xl mx-auto text-center text-[10px] text-slate-400 mt-2">
            Always verify medical guidance with a healthcare professional.
          </div>
        </div>
      </div>
    </main>
  );
}