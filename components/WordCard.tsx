
import React from 'react';
import { Translation } from '../types';

interface WordCardProps {
  data: Translation;
  onSave?: () => void;
  isSaved?: boolean;
}

const WordCard: React.FC<WordCardProps> = ({ data, onSave, isSaved }) => {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden transition-all hover:shadow-md animate-in fade-in slide-in-from-bottom-4 duration-500" dir="rtl">
      <div className="p-6">
        <div className="flex justify-between items-start mb-4">
          <div className="text-right">
            <span className="inline-block px-2 py-1 rounded-md bg-emerald-100 text-emerald-700 text-xs font-bold mb-2 tracking-wide uppercase">
              {data.wordType}
            </span>
            <h2 className="text-4xl font-bold font-arabic text-slate-800 mb-1 leading-relaxed">
              {data.arabic}
            </h2>
            <p className="text-slate-500 italic text-sm" dir="ltr">{data.transliteration}</p>
          </div>
          {onSave && (
            <button 
              onClick={onSave}
              className={`p-3 rounded-full transition-colors ${isSaved ? 'text-rose-500 bg-rose-50' : 'text-slate-400 bg-slate-50 hover:bg-slate-100'}`}
            >
              <i className={`${isSaved ? 'fas' : 'far'} fa-bookmark text-xl`}></i>
            </button>
          )}
        </div>

        <div className="space-y-4">
          <section className="text-right">
            <h3 className="text-emerald-600 font-semibold text-sm mb-1">المعنى (Arti)</h3>
            <p className="text-xl font-medium text-slate-900" dir="ltr">{data.indonesian}</p>
          </section>

          <section className="text-right">
            <h3 className="text-slate-500 font-semibold text-sm mb-2 uppercase tracking-tight">التعريف (Definisi)</h3>
            <p className="text-slate-600 leading-relaxed text-sm bg-slate-50 p-3 rounded-lg border-r-4 border-emerald-400" dir="ltr">
              {data.definition}
            </p>
          </section>

          <section className="text-right">
            <h3 className="text-slate-500 font-semibold text-sm mb-2 uppercase tracking-tight">أمثلة الاستخدام (Contoh)</h3>
            <div className="space-y-3">
              {data.examples.map((ex, idx) => (
                <div key={idx} className="bg-white border border-slate-100 p-3 rounded-xl shadow-sm">
                  <p className="text-right font-arabic text-xl text-slate-800 mb-1">{ex.ar}</p>
                  <p className="text-sm text-slate-500 text-left" dir="ltr">{ex.id}</p>
                </div>
              ))}
            </div>
          </section>

          {(data.synonyms.length > 0 || data.antonyms.length > 0) && (
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
              {data.synonyms.length > 0 && (
                <div className="text-right">
                  <h4 className="text-slate-400 text-xs font-bold uppercase mb-2">مرادفات</h4>
                  <div className="flex flex-wrap gap-2 justify-end">
                    {data.synonyms.map((s, i) => (
                      <span key={i} className="px-2 py-1 bg-blue-50 text-blue-600 rounded text-xs">{s}</span>
                    ))}
                  </div>
                </div>
              )}
              {data.antonyms.length > 0 && (
                <div className="text-right">
                  <h4 className="text-slate-400 text-xs font-bold uppercase mb-2">أضداد</h4>
                  <div className="flex flex-wrap gap-2 justify-end">
                    {data.antonyms.map((a, i) => (
                      <span key={i} className="px-2 py-1 bg-rose-50 text-rose-600 rounded text-xs">{a}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WordCard;
