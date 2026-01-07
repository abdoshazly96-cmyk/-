
import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, onSnapshot } from 'firebase/firestore';
import { GoogleGenAI, Modality, Type } from "@google/genai";
import { 
  Play, Pause, Download, Book, List, HelpCircle, 
  Search, X, Volume2, CheckCircle, AlertCircle, RotateCcw, Sparkles
} from 'lucide-react';

// --- CONFIGURATION ---
// Note: __firebase_config and __app_id are expected to be injected or pre-defined.
// Fallback to defaults if missing for development.
const firebaseConfig = typeof (window as any).__firebase_config !== 'undefined' 
  ? JSON.parse((window as any).__firebase_config) 
  : { apiKey: "fake-key", authDomain: "demo.firebaseapp.com", projectId: "demo-project" };

const appId = typeof (window as any).__app_id !== 'undefined' ? (window as any).__app_id : 'allimni-arabiya-v2';

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);

// Initialize Gemini SDK
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const App: React.FC = () => {
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState('reader');
  const [rawText, setRawText] = useState("");
  const [processedSentences, setProcessedSentences] = useState<string[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSentenceIndex, setCurrentSentenceIndex] = useState(0);
  const [selectedWord, setSelectedWord] = useState<any>(null);
  const [myWords, setMyWords] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [quizData, setQuizData] = useState<any[]>([]);
  const [quizScore, setQuizScore] = useState<{ answers: Record<number, number> }>({ answers: {} });
  const [dictionary, setDictionary] = useState<any[]>([]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isPlayingRef = useRef(false);

  // --- AUTH & FIRESTORE ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof (window as any).__initial_auth_token !== 'undefined' && (window as any).__initial_auth_token) {
          await signInWithCustomToken(auth, (window as any).__initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Auth Error:", err);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    const docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'vocabulary');
    return onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) setMyWords(docSnap.data().words || []);
    }, (error) => console.error("Firestore Error:", error));
  }, [user]);

  // --- API HELPERS (USING SDK) ---
  const fetchAI = async (prompt: string, isJson = false) => {
    let retries = 3;
    while (retries > 0) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: [{ parts: [{ text: prompt }] }],
          config: isJson ? { responseMimeType: "application/json" } : undefined
        });
        const text = response.text;
        if (!text) throw new Error("Empty AI response");
        return isJson ? JSON.parse(text) : text;
      } catch (err) {
        retries--;
        if (retries === 0) throw err;
        await new Promise(res => setTimeout(res, 2000));
      }
    }
  };

  const generateAudioUrl = async (text: string, isSingleWord = false) => {
    const instruction = isSingleWord 
      ? `نطق الكلمة العربية التالية بوضوح تام مع السكون في النهاية: ${text}`
      : `نطق النص التالي بصوت تعليمي فصيح وهادئ وواضح مع التشكيل الكامل: ${text}`;

    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: instruction }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } }
          }
        },
      });

      const audioData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioData) return null;
      
      return pcmToWav(audioData, 24000);
    } catch (err) {
      console.error("TTS Error:", err);
      return null;
    }
  };

  const pcmToWav = (base64Pcm: string, sampleRate: number) => {
    const binary = atob(base64Pcm);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    
    const wavHeader = new ArrayBuffer(44);
    const view = new DataView(wavHeader);
    const writeString = (o: number, s: string) => { 
      for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); 
    };
    
    writeString(0, 'RIFF'); 
    view.setUint32(4, 36 + bytes.length, true);
    writeString(8, 'WAVE'); 
    writeString(12, 'fmt '); 
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); 
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true); 
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true); 
    view.setUint16(34, 16, true);
    writeString(36, 'data'); 
    view.setUint32(40, bytes.length, true);
    
    return URL.createObjectURL(new Blob([wavHeader, bytes], { type: 'audio/wav' }));
  };

  // --- CORE LOGIC ---
  const handleProcessText = async () => {
    if (!rawText.trim()) return;
    setIsLoading(true);
    try {
      const sentences = rawText.match(/[^.!?]+[.!?]*/g) || [rawText];
      setProcessedSentences(sentences);
      setCurrentSentenceIndex(0);
      
      const prompt = `
        حلل النص العربي التالي بدقة للمتعلمين الإندونيسيين: "${rawText}"
        1. استخرج أهم 5 كلمات صعبة وترجمها بدقة للإندونيسية.
        2. أنشئ 10 أسئلة اختيار من متعدد باللغة العربية لاختبار الفهم.
        تنسيق JSON: { 
          "dictionary": [{ "word": "", "id_trans": "Indonesian", "ar_def": "تعريف عربي موجز جداً", "ex1_ar": "مثال 1", "ex1_id": "Indo 1", "ex2_ar": "مثال 2", "ex2_id": "Indo 2" }],
          "quiz": [{ "q": "سؤال عربي", "options": ["Ar1", "Ar2", "Ar3", "Ar4"], "answer": 0, "explanation": "شرح الإجابة بالعربية" }]
        }
      `;
      const data = await fetchAI(prompt, true);
      setQuizData(data.quiz || []);
      setDictionary(data.dictionary || []);
    } catch (e) {
      console.error("Process error:", e);
    } finally {
      setIsLoading(false);
    }
  };

  const playSequentially = async (index: number) => {
    if (index >= processedSentences.length || !isPlayingRef.current) {
      if (index >= processedSentences.length) {
        setIsPlaying(false);
        isPlayingRef.current = false;
        setCurrentSentenceIndex(0);
      }
      return;
    }

    setCurrentSentenceIndex(index);
    const url = await generateAudioUrl(processedSentences[index], false);
    
    if (!url) {
      playSequentially(index + 1); 
      return;
    }

    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => { 
      if (isPlayingRef.current) playSequentially(index + 1); 
    };
    audio.play();
  };

  const togglePlayback = () => {
    if (isPlaying) {
      setIsPlaying(false);
      isPlayingRef.current = false;
      audioRef.current?.pause();
    } else {
      setIsPlaying(true);
      isPlayingRef.current = true;
      playSequentially(currentSentenceIndex);
    }
  };

  const resetPlayback = () => {
    setIsPlaying(false);
    isPlayingRef.current = false;
    audioRef.current?.pause();
    setCurrentSentenceIndex(0);
  };

  const handleWordClick = async (word: string) => {
    const cleanWord = word.replace(/[^\u0621-\u064A\u064B-\u0652]/g, "");
    if (!cleanWord) return;
    setIsLoading(true);
    try {
      const prompt = `
        اشرح الكلمة العربية "${cleanWord}" بدقة للمتعلمين الإندونيسيين.
        تنسيق JSON: {
          "word": "${cleanWord}",
          "translation": "Indonesian",
          "ar_explanation": "شرح عربي موجز جداً",
          "examples": [
            {"ar": "مثال جملة 1", "id": "Arti Indo 1"},
            {"ar": "مثال جملة 2", "id": "Arti Indo 2"}
          ]
        }
      `;
      const info = await fetchAI(prompt, true);
      setSelectedWord(info);
      saveToMyWords(info);
    } catch (e) {
      console.error("Word definition error:", e);
    } finally {
      setIsLoading(false);
    }
  };

  const saveToMyWords = async (wordObj: any) => {
    if (!user || !wordObj) return;
    const docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'vocabulary');
    const snap = await getDoc(docRef);
    const current = snap.exists() ? snap.data().words || [] : [];
    if (!current.find((w: any) => w.word === wordObj.word)) {
      await setDoc(docRef, { words: [...current, wordObj] }, { merge: true });
    }
  };

  const playGeneric = async (text: string, isSingle = false) => {
    const url = await generateAudioUrl(text, isSingle);
    if (url) new Audio(url).play();
  };

  const downloadAudio = async (text: string, name: string, isSingle: boolean) => {
    const url = await generateAudioUrl(text, isSingle);
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}.wav`;
    a.click();
  };

  const handleQuizAnswer = async (qIdx: number, oIdx: number) => {
    const isCorrect = quizData[qIdx].answer === oIdx;
    setQuizScore(p => ({ ...p, answers: { ...p.answers, [qIdx]: oIdx } }));
    
    const feedbackText = isCorrect ? "أحسنت، إجابة صحيحة" : "عذراً، الإجابة خاطئة";
    playGeneric(feedbackText, true);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-28 text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <nav className="sticky top-0 z-40 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3 group cursor-pointer">
            <div className="w-12 h-12 bg-emerald-600 rounded-2xl flex items-center justify-center text-white text-3xl font-arabic shadow-lg group-hover:scale-110 transition-transform">ع</div>
            <div>
               <h1 className="text-2xl font-black text-emerald-600 tracking-tight leading-none">علمني العربية</h1>
               <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Powered by Gemini AI</span>
            </div>
          </div>
          <div className="hidden md:flex gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl">
            {[
              { id: 'reader', label: 'القارئ الذكي', icon: Book },
              { id: 'dictionary', label: 'القاموس', icon: Search },
              { id: 'vocabulary', label: 'كلماتي', icon: List },
              { id: 'quiz', label: 'الاختبار', icon: HelpCircle }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold transition-all ${activeTab === tab.id ? 'bg-white dark:bg-slate-700 text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
              >
                <tab.icon size={18} /> {tab.label}
              </button>
            ))}
          </div>
        </div>
      </nav>

      <main className="max-w-5xl mx-auto p-6 mt-4">
        {isLoading && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-white/60 dark:bg-black/60 backdrop-blur-md">
            <div className="text-center space-y-6">
              <div className="relative">
                <div className="w-20 h-20 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
                <div className="absolute inset-0 flex items-center justify-center">
                   <Sparkles className="text-emerald-500 animate-pulse" size={24} />
                </div>
              </div>
              <p className="text-emerald-700 dark:text-emerald-400 font-bold animate-pulse text-lg font-arabic text-right">جاري معالجة اللغة العربية بذكاء...</p>
            </div>
          </div>
        )}

        {activeTab === 'reader' && (
          <div className="space-y-8 animate-in fade-in duration-500">
            <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-xl border border-slate-100 dark:border-slate-800">
              <textarea
                className="w-full h-48 p-6 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-emerald-500 rounded-3xl text-3xl font-arabic resize-none transition-all text-right leading-relaxed no-scrollbar"
                placeholder="ضع النص العربي هنا للقراءة والتحليل..."
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                dir="rtl"
              />
              <div className="mt-6 flex flex-wrap gap-4">
                <button onClick={handleProcessText} className="px-8 py-3 bg-emerald-600 text-white rounded-2xl font-bold flex items-center gap-3 hover:bg-emerald-700 active:scale-95 transition-all shadow-xl shadow-emerald-200 dark:shadow-none">
                  <Sparkles size={20} /> تحليل النص بالذكاء الاصطناعي
                </button>
                
                {processedSentences.length > 0 && (
                  <div className="flex gap-3">
                    <button onClick={togglePlayback} className="px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold flex items-center gap-3 hover:bg-blue-700 active:scale-95 transition-all shadow-xl shadow-blue-200 dark:shadow-none">
                      {isPlaying ? <Pause size={20} /> : <Play size={20} />} 
                      {isPlaying ? "إيقاف مؤقت" : (currentSentenceIndex > 0 ? "استكمال القراءة" : "بدء القراءة الصوتية")}
                    </button>
                    
                    <button 
                      onClick={resetPlayback} 
                      className="p-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-2xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700" 
                      title="البدء من جديد"
                    >
                      <RotateCcw size={24} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {processedSentences.length > 0 && (
              <div className="bg-white dark:bg-slate-900 p-12 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-800 text-5xl font-arabic text-right dir-rtl transition-all leading-[5rem]">
                {processedSentences.map((sentence, sIdx) => (
                  <span key={sIdx} className={`transition-all duration-700 rounded-2xl px-3 py-2 inline-block ${currentSentenceIndex === sIdx ? 'bg-emerald-50 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 ring-4 ring-emerald-200 dark:ring-emerald-800/60' : ''}`}>
                    {sentence.split(" ").map((word, wIdx) => (
                      <span 
                        key={wIdx} 
                        onClick={() => handleWordClick(word)} 
                        className="cursor-pointer hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded-lg px-1 transition-all inline-block mx-1"
                      >
                        {word}
                      </span>
                    ))}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'dictionary' && (
          <div className="grid gap-6 md:grid-cols-2 animate-in fade-in duration-500">
            {dictionary.map((item, idx) => (
              <div key={idx} className="bg-white dark:bg-slate-900 p-8 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-lg hover:translate-y-[-4px] transition-all group">
                <div className="flex justify-between items-start mb-6">
                  <h4 className="text-4xl font-arabic text-emerald-600 dark:text-emerald-400">{item.word}</h4>
                  <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => playGeneric(item.word, true)} className="p-3 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 rounded-xl hover:bg-emerald-100"><Volume2 size={20} /></button>
                      <button onClick={() => downloadAudio(item.word, item.word, true)} className="p-3 text-slate-400 hover:text-emerald-600"><Download size={20} /></button>
                  </div>
                </div>
                <div className="mb-6 space-y-2">
                  <p className="text-xl font-bold text-slate-800 dark:text-slate-100">{item.id_trans}</p>
                  <p className="text-md font-arabic text-slate-500 dark:text-slate-400 italic">شرح: {item.ar_def}</p>
                </div>
                
                <div className="space-y-4 pt-6 border-t border-slate-50 dark:border-slate-800">
                  <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-transparent hover:border-emerald-100 transition-all">
                      <p className="text-right font-arabic text-2xl text-slate-700 dark:text-slate-200 mb-2 leading-relaxed">{item.ex1_ar}</p>
                      <div className="flex justify-between items-center">
                          <p className="text-sm text-slate-400">{item.ex1_id}</p>
                          <button onClick={() => playGeneric(item.ex1_ar)} className="text-emerald-500 hover:scale-110 transition-transform"><Volume2 size={18}/></button>
                      </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'vocabulary' && (
          <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
            <h2 className="text-3xl font-black text-slate-800 dark:text-white flex items-center gap-3"><List className="text-emerald-600" size={32} /> كلماتي المحفوظة</h2>
            {myWords.length === 0 ? (
              <div className="text-center py-32 bg-white dark:bg-slate-900 rounded-[3rem] border-4 border-dashed border-slate-100 dark:border-slate-800">
                <div className="mb-4 text-slate-200 dark:text-slate-800 flex justify-center"><Book size={80} /></div>
                <p className="text-slate-400 text-lg">لم تضف أي كلمات بعد، ابدأ باستكشاف النصوص!</p>
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2">
                {myWords.map((w, idx) => (
                  <div key={idx} className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-xl transition-all group">
                    <div className="flex justify-between items-center mb-6">
                      <div className="flex items-center gap-4">
                        <button onClick={() => playGeneric(w.word, true)} className="p-4 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 rounded-2xl hover:scale-105 transition-all"><Volume2 size={24} /></button>
                        <h4 className="text-4xl font-arabic">{w.word}</h4>
                      </div>
                      <button onClick={() => downloadAudio(w.word, w.word, true)} className="p-2 text-slate-300 hover:text-emerald-600 opacity-0 group-hover:opacity-100 transition-all"><Download size={20}/></button>
                    </div>
                    <div className="bg-emerald-50/30 dark:bg-emerald-900/10 p-4 rounded-2xl border-r-4 border-emerald-500 mb-6">
                      <p className="text-xl font-bold text-slate-800 dark:text-slate-100">{w.translation}</p>
                      <p className="text-sm font-arabic text-emerald-600 dark:text-emerald-400 italic mt-2">{w.ar_explanation}</p>
                    </div>
                    
                    <div className="space-y-4">
                      {w.examples?.slice(0, 2).map((ex: any, exIdx: number) => (
                        <div key={exIdx} className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-100 dark:border-slate-700/50">
                          <p className="text-right font-arabic text-2xl text-slate-700 dark:text-slate-300 mb-2 leading-relaxed">{ex.ar}</p>
                          <div className="flex justify-between items-center">
                              <p className="text-xs text-slate-400">{ex.id}</p>
                              <button onClick={() => playGeneric(ex.ar)} className="text-emerald-500 p-1 hover:bg-emerald-50 rounded-lg"><Volume2 size={16}/></button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'quiz' && (
          <div className="max-w-3xl mx-auto space-y-8 animate-in zoom-in-95 duration-500">
            <div className="bg-emerald-600 p-10 rounded-[2.5rem] text-white shadow-2xl text-center relative overflow-hidden">
              <Sparkles className="absolute top-4 right-4 opacity-20" size={40} />
              <h2 className="text-4xl font-black mb-2">تحدي الاستيعاب</h2>
              <p className="text-emerald-100 italic text-lg font-arabic">اختبر مدى فهمك للنص الذي قرأته</p>
            </div>
            
            {quizData.length === 0 ? (
              <div className="text-center py-32 bg-white dark:bg-slate-900 rounded-[3rem] border border-slate-100 dark:border-slate-800 shadow-sm">
                <HelpCircle className="mx-auto text-slate-100 dark:text-slate-800 mb-6" size={80} />
                <p className="text-slate-400 text-lg">قم بتحليل نص أولاً ليقوم جيميني بتوليد الأسئلة لك.</p>
              </div>
            ) : quizData.map((q, idx) => (
              <div key={idx} className="bg-white dark:bg-slate-900 p-10 rounded-[2rem] shadow-xl border border-slate-100 dark:border-slate-800 space-y-8">
                <h4 className="text-3xl font-arabic text-right dir-rtl leading-relaxed border-r-4 border-emerald-500 pr-6">{idx + 1}. {q.q}</h4>
                <div className="grid gap-4">
                  {q.options?.map((opt: string, oIdx: number) => {
                    const answered = quizScore.answers[idx] !== undefined;
                    const isCorrect = q.answer === oIdx;
                    const isSelected = quizScore.answers[idx] === oIdx;
                    return (
                      <button
                        key={oIdx}
                        disabled={answered}
                        onClick={() => handleQuizAnswer(idx, oIdx)}
                        className={`p-6 rounded-3xl border-2 text-right font-arabic text-2xl transition-all flex items-center justify-between gap-6 ${
                          answered 
                          ? isCorrect ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-200 shadow-md' : isSelected ? 'border-red-500 bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-200' : 'border-slate-50 dark:border-slate-800 opacity-40'
                          : 'border-slate-100 dark:border-slate-800 hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-900/10 hover:shadow-lg'
                        }`}
                      >
                        <span className="flex-1">{opt}</span>
                        {answered && isCorrect && <CheckCircle size={24} className="text-emerald-600 shrink-0" />}
                        {answered && !isCorrect && isSelected && <AlertCircle size={24} className="text-red-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                {quizScore.answers[idx] !== undefined && (
                  <div className="p-8 bg-blue-50 dark:bg-blue-900/20 rounded-3xl border border-blue-100 dark:border-blue-800 text-right font-arabic text-xl leading-relaxed">
                    <div className="flex items-center gap-2 mb-2 text-blue-700 dark:text-blue-400 font-bold">
                       <Sparkles size={18} />
                       <span>لماذا هذه هي الإجابة؟</span>
                    </div>
                    <p className="text-blue-900/80 dark:text-blue-200/80">{q.explanation}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Word Info Modal */}
        {selectedWord && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="p-8 bg-emerald-600 text-white flex justify-between items-center">
                <h3 className="text-5xl font-arabic">{selectedWord.word}</h3>
                <div className="flex gap-2">
                  <button onClick={() => downloadAudio(selectedWord.word, selectedWord.word, true)} className="p-3 hover:bg-white/20 rounded-2xl transition-colors"><Download size={24} /></button>
                  <button onClick={() => setSelectedWord(null)} className="p-3 hover:bg-white/20 rounded-2xl transition-colors"><X size={28} /></button>
                </div>
              </div>
              <div className="p-8 space-y-8">
                <div className="flex items-center gap-6">
                  <button onClick={() => playGeneric(selectedWord.word, true)} className="p-6 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 rounded-[2rem] hover:scale-105 transition-all shadow-inner">
                    <Volume2 size={32} />
                  </button>
                  <div className="flex-1">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">المعنى بالإندونيسية (Arti)</p>
                    <p className="text-3xl font-black text-slate-800 dark:text-slate-100 leading-none">{selectedWord.translation}</p>
                    <p className="text-lg font-arabic text-emerald-600 dark:text-emerald-400 mt-3 italic leading-tight">{selectedWord.ar_explanation}</p>
                  </div>
                </div>
                <div className="space-y-4">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest border-b pb-2">أمثلة توضيحية منطوقة</p>
                  {selectedWord.examples?.map((ex: any, i: number) => (
                    <div key={i} className="bg-slate-50 dark:bg-slate-800/60 p-5 rounded-3xl border border-slate-100 dark:border-slate-700/50 group relative">
                      <p className="text-right font-arabic text-3xl text-emerald-700 dark:text-emerald-400 mb-3 leading-relaxed">{ex.ar}</p>
                      <div className="flex justify-between items-center">
                          <p className="text-sm text-slate-500 font-medium">{ex.id}</p>
                          <div className="flex gap-2 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={() => playGeneric(ex.ar)} className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-xl"><Volume2 size={20}/></button>
                              <button onClick={() => downloadAudio(ex.ar, `ex_${i}`, false)} className="p-2 text-slate-400 hover:text-emerald-600 rounded-xl"><Download size={20}/></button>
                          </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-4 flex justify-around z-40 rounded-t-[2rem] shadow-2xl">
        {[
          { id: 'reader', icon: Book, label: 'القارئ' },
          { id: 'dictionary', icon: Search, label: 'القاموس' },
          { id: 'vocabulary', icon: List, label: 'كلماتي' },
          { id: 'quiz', icon: HelpCircle, label: 'اختبار' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex flex-col items-center gap-1 px-4 py-1 transition-all ${activeTab === tab.id ? 'text-emerald-600 scale-110' : 'text-slate-300'}`}
          >
            <tab.icon size={24} />
            <span className="text-[10px] font-bold">{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};

export default App;
