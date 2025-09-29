"use client";

import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { motion } from "framer-motion";
import { SendHorizonal, Upload, X, Copy } from "lucide-react";

interface Message {
  id: number;
  role: "user" | "ai" | "system";
  content: string;
}

const formatAIContent = (content: string, query: string = "") => {
  const lines = content.split("\n");
  return lines.map((line, idx) => {
    const formatted = highlightText(line, query);
    if (line.trim().startsWith("##")) {
      return (
        <div key={idx} className="text-xl font-semibold mb-1">
          {formatted}
        </div>
      );
    } else if (line.trim().startsWith("-")) {
      return (
        <div key={idx} className="ml-4 list-disc">
          {formatted}
        </div>
      );
    } else if (line.trim().startsWith(">")) {
      return (
        <blockquote
          key={idx}
          className="border-l-4 border-gray-400 pl-4 italic text-gray-600 dark:text-gray-300"
        >
          {formatted}
        </blockquote>
      );
    } else {
      return (
        <div key={idx} className="mb-1 leading-relaxed">
          {formatted}
        </div>
      );
    }
  });
};

const highlightText = (text: string, query: string) => {
  if (!query.trim()) return text;
  const regex = new RegExp(`(${query})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, i) =>
    regex.test(part) ? (
      <mark key={i} className="bg-yellow-300 dark:bg-yellow-600">
        {part}
      </mark>
    ) : (
      part
    )
  );
};

const ChatbotUI: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [activeFormats, setActiveFormats] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [recordingMain, setRecordingMain] = useState(false);
  const [recordingSearch, setRecordingSearch] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLDivElement | null>(null);
  const uploadedContentRef = useRef<string>("");
  const lastFocusedRef = useRef<"input" | "search">("input");

  const recognitionMainRef = useRef<any>(null);
  const recognitionSearchRef = useRef<any>(null);

  // Dark mode effect
  useEffect(() => {
    const htmlTag = document.documentElement;
    darkMode
      ? htmlTag.classList.add("dark")
      : htmlTag.classList.remove("dark");
    htmlTag.style.backgroundColor = darkMode ? "#111827" : "#ffffff";
  }, [darkMode]);

  // Load messages from localStorage
  useEffect(() => {
    const stored = localStorage.getItem("chat_messages");
    if (stored) {
      try {
        const parsed: Message[] = JSON.parse(stored);
        setMessages(parsed);
      } catch {
        console.warn("Failed to parse chat history from localStorage.");
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("chat_messages", JSON.stringify(messages));
  }, [messages]);

  // Persist sessionId
  useEffect(() => {
    const storedSession = localStorage.getItem("chat_session_id");
    if (storedSession) setSessionId(storedSession);
  }, []);

  useEffect(() => {
    if (sessionId) localStorage.setItem("chat_session_id", sessionId);
  }, [sessionId]);

  // Auto-scroll
  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // SpeechRecognition initialization
  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      recognitionMainRef.current = new SpeechRecognition();
      recognitionMainRef.current.continuous = false;
      recognitionMainRef.current.interimResults = false;
      recognitionMainRef.current.lang = "en-US";

      recognitionSearchRef.current = new SpeechRecognition();
      recognitionSearchRef.current.continuous = false;
      recognitionSearchRef.current.interimResults = false;
      recognitionSearchRef.current.lang = "en-US";
    }
  }, []);

  const startListeningMain = () => {
    if (recognitionMainRef.current) {
      if (recordingMain) {
        recognitionMainRef.current.stop();
        setRecordingMain(false);
      } else {
        setRecordingMain(true);
        recognitionMainRef.current.start();
        recognitionMainRef.current.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          if (inputRef.current) {
            inputRef.current.innerText +=
              (inputRef.current.innerText ? " " : "") + transcript;
          }
        };
        recognitionMainRef.current.onend = () => setRecordingMain(false);
      }
    }
  };

  const startListeningSearch = () => {
    if (recognitionSearchRef.current) {
      if (recordingSearch) {
        recognitionSearchRef.current.stop();
        setRecordingSearch(false);
      } else {
        setRecordingSearch(true);
        recognitionSearchRef.current.start();
        recognitionSearchRef.current.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          if (searchRef.current) {
            searchRef.current.innerText +=
              (searchRef.current.innerText ? " " : "") + transcript;
          }
        };
        recognitionSearchRef.current.onend = () => setRecordingSearch(false);
      }
    }
  };

  const toggleDarkMode = () => setDarkMode((prev) => !prev);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const sendMessage = async () => {
    const textContent = inputRef.current?.innerText.trim();
    if (!textContent) return;

    const userMessage: Message = {
      id: Date.now(),
      role: "user",
      content: textContent,
    };

    setMessages((prev) => [...prev, userMessage]);
    inputRef.current!.innerText = "";
    setLoading(true);

    try {
      const promptText = uploadedContentRef.current
        ? `${textContent}\n\n[Uploaded Content]\n${uploadedContentRef.current}`
        : textContent;

      const response = await fetch("https://myaichatbot-backend.onrender.com/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: {
            messages: [
              { role: "user", content: [{ type: "text", text: promptText }] },
            ],
          },
          session_id: sessionId,
          temperature: 0.7,
          candidateCount: 1,
          maxOutputTokens: 1024,
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      if (!sessionId && data.session_id) setSessionId(data.session_id);

      const aiText = data?.ai_response || "🤖 No text returned";

      const aiReply: Message = {
        id: Date.now() + Math.random(),
        role: "ai",
        content: aiText,
      };

      setMessages((prev) => [...prev, aiReply]);
    } catch (error) {
      console.error("AI request error:", error);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + Math.random(),
          role: "ai",
          content: "❌ An error occurred. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const removeMessageById = (id: number) => {
    setMessages((prev) => prev.filter((msg) => msg.id !== id));
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const fileType = file.type;
    const messageId = Date.now() + Math.random();

    if (fileType === "application/pdf") {
      const reader = new FileReader();
      reader.onload = async () => {
        const typedArray = new Uint8Array(reader.result as ArrayBuffer);
        const pdf = await (window as any).pdfjsLib.getDocument({ data: typedArray }).promise;
        let fullText = "";

        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          const text = content.items.map((item: any) => item.str).join(" ");
          fullText += text + "\n";
        }

        uploadedContentRef.current = fullText;

        setMessages((prev) => [
          ...prev,
          { id: messageId, role: "system", content: `📄 Uploaded PDF: ${file.name}` },
        ]);
      };
      reader.readAsArrayBuffer(file);
    } else {
      setMessages((prev) => [
        ...prev,
        { id: messageId, role: "system", content: `📎 Uploaded file: ${file.name}` },
      ]);
    }
  };

  const clearChat = () => setShowConfirmModal(true);
  const confirmClear = () => {
    setMessages([]);
    uploadedContentRef.current = "";
    localStorage.removeItem("chat_messages");
    localStorage.removeItem("chat_session_id");
    setSessionId(null);
    setShowConfirmModal(false);
  };

  const applyFormat = (command: string) => {
    document.execCommand(command);
    setActiveFormats((prev) =>
      prev.includes(command)
        ? prev.filter((cmd) => cmd !== command)
        : [...prev, command]
    );
    if (lastFocusedRef.current === "input") {
      inputRef.current?.focus();
    } else {
      searchRef.current?.focus();
    }
  };

  const handleCopy = (content: string) => {
    navigator.clipboard.writeText(content);
  };

  const handleSearch = () => {
    setSearchQuery(searchRef.current?.innerText.trim() || "");
  };

  return (
    <div className="min-h-screen transition-colors duration-300">
      <div className="flex flex-col h-screen w-full max-w-2xl mx-auto p-4 relative">
        {/* Header */}
        <div className="flex justify-between items-center mb-2">
          <button onClick={clearChat} className="p-1 text-2xl" aria-label="Clear Chat">🗑️</button>
          <h1 className="text-3xl font-bold text-center flex-1">My AI Chatbot 🤖</h1>
          <button onClick={toggleDarkMode} className="p-1 text-2xl" aria-label="Toggle Theme">
            {darkMode ? "🌞" : "🌚"}
          </button>
        </div>

        {/* Format Buttons */}
        <div className="absolute right-[-70px] top-1/4 flex flex-col gap-2 p-2 bg-white dark:bg-gray-800 rounded-xl shadow-md border dark:border-gray-700">
          {[
            { label: "B", cmd: "bold" },
            { label: "I", cmd: "italic" },
            { label: "U", cmd: "underline" },
            { label: "X²", cmd: "superscript" },
            { label: "X₂", cmd: "subscript" },
            { label: "↶", cmd: "undo" },
            { label: "↷", cmd: "redo" }
          ].map(({ label, cmd }, index) => {
            const isActive = activeFormats.includes(cmd);
            return (
              <button
                key={index}
                onClick={() => applyFormat(cmd)}
                className={`w-10 h-10 ${isActive ? "bg-blue-500 text-white" : "bg-black text-white"} hover:brightness-110 active:scale-95 transition-transform font-bold rounded-full shadow`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Chat Card */}
        <Card className="flex-1 overflow-hidden border shadow-md">
          <CardContent className="p-0 h-full">
            <ScrollArea className="h-full p-4">
              <div className="flex flex-col gap-3 pt-6">
                {messages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    className={`relative px-3 py-2 rounded-2xl w-fit max-w-[75%] text-sm break-words text-lg 
                      ${msg.role === "user"
                        ? "bg-blue-500 text-white self-end"
                        : msg.role === "ai"
                          ? "bg-gray-200 text-black dark:bg-gray-700 dark:text-white self-start"
                          : "bg-green-100 text-black dark:bg-green-800 dark:text-white self-center"
                      }`}

                    style={{ paddingRight: msg.role !== "system" ? "2.5rem" : undefined }}
                  >
                    <div>
                      {msg.role === "ai"
                        ? formatAIContent(msg.content, searchQuery)
                        : highlightText(msg.content, searchQuery)}
                    </div>

                    {(msg.role === "ai" || msg.role === "user") && (
                      <button
                        onClick={() => handleCopy(msg.content)}
                        className={`absolute top-2 right-2 p-1 rounded-full active:scale-90 transition-transform 
                          ${msg.role === "user"
                            ? "bg-blue-600 hover:bg-blue-700 text-white"
                            : "bg-gray-400 hover:bg-gray-500 text-white"
                          }`}
                        aria-label="Copy message"
                      >
                        <Copy size={14} />
                      </button>
                    )}

                    {msg.role === "system" && (
                      <button
                        onClick={() => removeMessageById(msg.id)}
                        className="absolute top-0 right-0 transform translate-x-1/2 -translate-y-1/2 bg-red-500 hover:bg-red-600 active:scale-95 transition-transform text-white rounded-full p-1 text-xs"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </motion.div>
                ))}
                {loading && <motion.div className="px-3 py-2 rounded-2xl w-fit bg-gray-200 text-black dark:bg-gray-700 dark:text-white self-start animate-pulse">Typing...</motion.div>}
                <div ref={scrollRef} />
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Input Area */}
        <div className="mt-4 flex items-center gap-2">
          <div
            ref={inputRef}
            contentEditable
            onFocus={() => (lastFocusedRef.current = "input")}
            onKeyDown={handleKeyDown}
            className="flex-1 border px-3 py-2 rounded-md dark:bg-gray-700 dark:text-white outline-none min-h-[40px]"
          />
          <Button
            onClick={startListeningMain}
            size="icon"
            className="bg-blue-500 hover:bg-blue-600 active:scale-95 transition-transform text-white"
          >
            {recordingMain ? <span className="animate-pulse">🔊</span> : "🎙️"}
          </Button>
          <Button onClick={sendMessage} size="icon" disabled={loading} className="bg-blue-500 hover:bg-blue-600 active:scale-95 transition-transform text-white">
            <SendHorizonal size={18} />
          </Button>
          <Button size="icon" onClick={() => fileInputRef.current?.click()} className="bg-blue-500 hover:bg-blue-600 active:scale-95 transition-transform text-white">
            <Upload size={18} />
          </Button>
          <input ref={fileInputRef} type="file" accept=".pdf,.txt,.doc,.docx" onChange={handleFileUpload} className="hidden" />
        </div>

        {/* Search Box */}
        <div className="mt-2 flex items-center gap-2">
          <div
            ref={searchRef}
            contentEditable
            onFocus={() => (lastFocusedRef.current = "search")}
            className="flex-1 border px-3 py-2 rounded-md dark:bg-gray-700 dark:text-white outline-none min-h-[40px]"
          />
          <Button
            onClick={startListeningSearch}
            size="icon"
            className="bg-blue-500 hover:bg-blue-600 active:scale-95 transition-transform text-white"
          >
            {recordingSearch ? <span className="animate-pulse">🔊</span> : "🎙️"}
          </Button>
          <Button onClick={handleSearch} className="bg-blue-500 hover:bg-blue-600 active:scale-95 transition-transform text-white">
            Search
          </Button>
        </div>

        {/* Confirm Modal */}
        {showConfirmModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40">
            <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg w-[90%] max-w-sm">
              <h2 className="text-lg font-semibold mb-4">Clear all chat history?</h2>
              <div className="flex justify-end gap-3">
                <Button onClick={() => setShowConfirmModal(false)} variant="outline">Cancel</Button>
                <Button onClick={confirmClear} className="bg-red-500 hover:bg-red-600 active:scale-95 transition-transform text-white">Clear</Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatbotUI;
