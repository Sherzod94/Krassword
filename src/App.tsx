import React, { useState, useEffect, useRef } from 'react';
import { Plus, Trash2, Grid, Download, Eye, Play, Settings, Moon, Sun, Languages, Check, RefreshCw, FileImage, FileText, Share2, CloudUpload, Link, Copy, ExternalLink } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { QuestionAnswer, CrosswordGrid as CrosswordGridType, Language } from './types';
import { generateCrossword, convertToCyrillic } from './lib/crossword';
import { cn } from './lib/utils';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { supabase } from './lib/supabase';

export default function App() {
  const [items, setItems] = useState<QuestionAnswer[]>([
    { id: '1', question: 'O\'zbekiston poytaxti', answer: 'TOSHKENT' },
    { id: '2', question: 'Eng katta sayyora', answer: 'YUPITER' },
    { id: '3', question: 'Suvning kimyoviy formulasi', answer: 'H2O' },
  ]);
  const [grid, setGrid] = useState<CrosswordGridType | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [language, setLanguage] = useState<Language>('latin');
  const [mode, setMode] = useState<'edit' | 'solve' | 'preview'>('edit');
  const [userAnswers, setUserAnswers] = useState<{ [key: string]: string }>({});
  const [showAnswers, setShowAnswers] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isStudentView, setIsStudentView] = useState(false);
  const [isCloudSaving, setIsCloudSaving] = useState(false);
  const [cloudId, setCloudId] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [isLoadingFromCloud, setIsLoadingFromCloud] = useState(false);

  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    
    if (id) {
      loadFromCloud(id);
    } else {
      const saved = localStorage.getItem('krossvord_items');
      if (saved) {
        try {
          setItems(JSON.parse(saved));
        } catch (e) {
          console.error('Failed to load saved items', e);
        }
      }
    }
    
    const savedTheme = localStorage.getItem('krossvord_theme');
    if (savedTheme === 'dark') setIsDarkMode(true);
    
    const savedLanguage = localStorage.getItem('krossvord_language');
    if (savedLanguage) setLanguage(savedLanguage as Language);

    // Sync across tabs
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'krossvord_items' && e.newValue) {
        try {
          setItems(JSON.parse(e.newValue));
        } catch (err) {
          console.error('Failed to parse storage items', err);
        }
      }
      if (e.key === 'krossvord_grid' && e.newValue) {
        try {
          setGrid(JSON.parse(e.newValue));
          setUserAnswers({}); // Reset answers when grid changes
        } catch (err) {
          console.error('Failed to parse storage grid', err);
        }
      }
      if (e.key === 'krossvord_theme') {
        setIsDarkMode(e.newValue === 'dark');
      }
      if (e.key === 'krossvord_language' && e.newValue) {
        setLanguage(e.newValue as Language);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  useEffect(() => {
    localStorage.setItem('krossvord_items', JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('krossvord_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('krossvord_theme', 'light');
    }
  }, [isDarkMode]);

  useEffect(() => {
    localStorage.setItem('krossvord_language', language);
  }, [language]);

  const loadFromCloud = async (id: string) => {
    setIsLoadingFromCloud(true);
    try {
      const { data, error } = await supabase
        .from('crosswords')
        .select('*')
        .eq('id', id)
        .single();
      
      if (error) throw error;
      
      if (data) {
        setItems(data.items);
        setGrid(data.grid);
        setCloudId(data.id);
        setIsStudentView(true);
        setMode('solve');
      }
    } catch (err) {
      console.error('Error loading from cloud:', err);
      setError('Krossvordni bulutdan yuklab bo\'lmadi. ID noto\'g\'ri bo\'lishi mumkin.');
    } finally {
      setIsLoadingFromCloud(false);
    }
  };

  const saveToCloud = async () => {
    if (!grid) return;
    
    setIsCloudSaving(true);
    setError(null);
    
    try {
      const { data, error } = await supabase
        .from('crosswords')
        .upsert({
          id: cloudId || undefined,
          items: items,
          grid: grid,
          title: 'Krossvord'
        })
        .select()
        .single();
        
      if (error) throw error;
      
      if (data) {
        setCloudId(data.id);
        setShowShareModal(true);
      }
    } catch (err) {
      console.error('Error saving to cloud:', err);
      setError('Bulutga saqlashda xatolik yuz berdi. Iltimos, qaytadan urinib ko\'ring.');
    } finally {
      setIsCloudSaving(false);
    }
  };

  useEffect(() => {
    if (isStudentView) {
      setMode('solve');
      const savedGrid = localStorage.getItem('krossvord_grid');
      if (savedGrid) {
        try {
          setGrid(JSON.parse(savedGrid));
        } catch (e) {
          console.error('Failed to load saved grid', e);
        }
      }
    }
  }, [isStudentView]);

  const addItem = () => {
    setItems([...items, { id: Date.now().toString(), question: '', answer: '' }]);
  };

  const removeItem = (id: string) => {
    setItems(items.filter(item => item.id !== id));
  };

  const updateItem = (id: string, field: keyof QuestionAnswer, value: string) => {
    setItems(items.map(item => {
      if (item.id === id) {
        let val = value;
        if (field === 'answer') {
          val = value.toUpperCase().replace(/\s/g, '');
        }
        return { ...item, [field]: val };
      }
      return item;
    }));
  };

  const handleGenerate = () => {
    // Validation
    const emptyFields = items.some(item => !item.question || !item.answer);
    if (emptyFields) {
      setError('Iltimos, barcha savol va javoblarni to\'ldiring.');
      return;
    }

    const answers = items.map(item => item.answer);
    const duplicates = answers.filter((item, index) => answers.indexOf(item) !== index);
    if (duplicates.length > 0) {
      setError('Takroriy javoblar mavjud: ' + duplicates.join(', '));
      return;
    }

    setError(null);
    const generated = generateCrossword(items);
    if (generated) {
      setGrid(generated);
      localStorage.setItem('krossvord_grid', JSON.stringify(generated));
      // If we are already in student view, keep it solve mode
      if (!isStudentView) {
        setMode('preview');
      } else {
        setMode('solve');
      }
      setUserAnswers({});
      setShowAnswers(false);
    } else {
      setError('Krossvordni generatsiya qilib bo\'lmadi. Iltimos, boshqa so\'zlarni sinab ko\'ring.');
    }
  };

  const [isExporting, setIsExporting] = useState(false);

  const exportAsImage = async (withAnswers: boolean) => {
    if (!gridRef.current) return;
    setIsExporting(true);
    setError(null);
    
    const originalShowAnswers = showAnswers;
    const originalMode = mode;
    
    setShowAnswers(withAnswers);
    setMode('preview'); // Use preview mode for cleaner export
    
    try {
      // Wait for DOM to update and animations to settle
      await new Promise(resolve => setTimeout(resolve, 500));
      
      const canvas = await html2canvas(gridRef.current, {
        scale: 3, // Higher quality
        useCORS: true,
        backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
        logging: false,
        onclone: (clonedDoc) => {
          // Fix for oklch color function which html2canvas doesn't support
          const elements = clonedDoc.getElementsByTagName('*');
          for (let i = 0; i < elements.length; i++) {
            const el = elements[i] as HTMLElement;
            const style = window.getComputedStyle(el);
            // If the element has a background or text color using oklch, it might fail
            // We can try to force computed styles which usually converts oklch to rgb in the browser's view
            // but html2canvas sometimes reads the raw CSS.
            // A more robust way is to manually override common classes or just let the browser's computed style handle it
            // by setting the style explicitly to the computed value.
            if (style.color.includes('oklch')) el.style.color = 'currentColor';
            if (style.backgroundColor.includes('oklch')) {
              el.style.backgroundColor = isDarkMode ? '#1e293b' : '#f8fafc';
            }
            if (style.borderColor.includes('oklch')) {
              el.style.borderColor = isDarkMode ? '#334155' : '#e2e8f0';
            }
          }
        }
      });
      
      const link = document.createElement('a');
      link.download = `krossvord_${withAnswers ? 'javoblar' : 'bosh'}.png`;
      link.href = canvas.toDataURL('image/png', 1.0);
      link.click();
    } catch (err) {
      console.error('Export error:', err);
      setError('Rasmga eksport qilishda xatolik yuz berdi. Iltimos, qaytadan urinib ko\'ring.');
    } finally {
      setShowAnswers(originalShowAnswers);
      setMode(originalMode);
      setIsExporting(false);
    }
  };

  const exportAsPDF = async (withAnswers: boolean) => {
    if (!gridRef.current || !grid) return;
    setIsExporting(true);
    setError(null);
    
    const originalShowAnswers = showAnswers;
    const originalMode = mode;
    
    setShowAnswers(withAnswers);
    setMode('preview');
    
    try {
      // Wait for state updates and rendering
      await new Promise(resolve => setTimeout(resolve, 800));
      
      const canvas = await html2canvas(gridRef.current, {
        scale: 1.5, // Slightly lower scale for better compatibility
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        onclone: (clonedDoc) => {
          const elements = clonedDoc.getElementsByTagName('*');
          for (let i = 0; i < elements.length; i++) {
            const el = elements[i] as HTMLElement;
            const style = window.getComputedStyle(el);
            if (style.color.includes('oklch')) el.style.color = '#1e293b';
            if (style.backgroundColor.includes('oklch')) el.style.backgroundColor = '#ffffff';
            if (style.borderColor.includes('oklch')) el.style.borderColor = '#e2e8f0';
          }
        }
      });
      
      if (!canvas || canvas.width === 0 || canvas.height === 0) {
        throw new Error('Canvas generation failed');
      }
      
      // Use JPEG with 0.8 quality for better memory management
      const imgData = canvas.toDataURL('image/jpeg', 0.8);
      
      const pdf = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a4',
        compress: true
      });
      
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const margin = 20;
      const availableWidth = pdfWidth - (margin * 2);
      
      // Header
      pdf.setFontSize(22);
      pdf.setTextColor(79, 70, 229);
      pdf.text('Krossvord', margin, 20);
      
      pdf.setFontSize(10);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`Sana: ${new Date().toLocaleDateString()}`, margin, 28);
      
      // Calculate image dimensions
      // 1px is approx 0.264583mm. Scale was 1.5
      const imgWidthMm = (canvas.width / 1.5) * 0.264583; 
      const finalImgWidth = Math.min(availableWidth, imgWidthMm);
      const finalImgHeight = (canvas.height * finalImgWidth) / canvas.width;
      
      // Center the image
      const xPos = (pdfWidth - finalImgWidth) / 2;
      pdf.addImage(imgData, 'JPEG', xPos, 35, finalImgWidth, finalImgHeight);
      
      let currentY = finalImgHeight + 50;
      
      // Clues Section
      const addClues = (title: string, direction: 'horizontal' | 'vertical', color: [number, number, number]) => {
        if (currentY > pdfHeight - 40) {
          pdf.addPage();
          currentY = 20;
        }
        
        pdf.setFontSize(16);
        pdf.setTextColor(...color);
        pdf.text(title, margin, currentY);
        currentY += 12;
        
        pdf.setFontSize(11);
        pdf.setTextColor(30, 41, 59);
        
        const clues = grid.placedWords.filter(w => w.direction === direction);
        clues.forEach(w => {
          // Ensure string is safe and not too long
          const questionText = (w.question || '').substring(0, 500);
          const text = `${w.number}. ${questionText}`;
          
          try {
            const splitText = pdf.splitTextToSize(text, availableWidth - 10);
            if (splitText && splitText.length > 0) {
              const textHeight = splitText.length * 6;
              
              if (currentY + textHeight > pdfHeight - 15) {
                pdf.addPage();
                currentY = 20;
              }
              
              pdf.text(splitText, margin + 5, currentY);
              currentY += textHeight + 2;
            }
          } catch (e) {
            console.warn('Clue rendering skipped for PDF:', text);
          }
        });
        currentY += 10;
      };
      
      addClues('Gorizontal:', 'horizontal', [79, 70, 229]);
      addClues('Vertikal:', 'vertical', [16, 185, 129]);

      pdf.save(`krossvord_${withAnswers ? 'javoblar' : 'bosh'}.pdf`);
    } catch (err) {
      console.error('PDF Export error:', err);
      setError('PDFga eksport qilishda xatolik yuz berdi. Iltimos, Rasm ko\'rinishida yuklab olishni sinab ko\'ring.');
    } finally {
      setShowAnswers(originalShowAnswers);
      setMode(originalMode);
      setIsExporting(false);
    }
  };

  const exportAsWord = async (withAnswers: boolean) => {
    if (!gridRef.current || !grid) return;
    setIsExporting(true);
    setError(null);
    
    const originalShowAnswers = showAnswers;
    const originalMode = mode;
    
    setShowAnswers(withAnswers);
    setMode('preview');
    
    try {
      await new Promise(resolve => setTimeout(resolve, 800));
      
      const canvas = await html2canvas(gridRef.current, {
        scale: 1.5,
        useCORS: true,
        backgroundColor: '#ffffff',
        onclone: (clonedDoc) => {
          const elements = clonedDoc.getElementsByTagName('*');
          for (let i = 0; i < elements.length; i++) {
            const el = elements[i] as HTMLElement;
            const style = window.getComputedStyle(el);
            if (style.color.includes('oklch')) el.style.color = '#1e293b';
            if (style.backgroundColor.includes('oklch')) el.style.backgroundColor = '#ffffff';
            if (style.borderColor.includes('oklch')) el.style.borderColor = '#e2e8f0';
          }
        }
      });
      
      const imgData = canvas.toDataURL('image/jpeg', 0.8);
      
      const horizontalClues = grid.placedWords
        .filter(w => w.direction === 'horizontal')
        .map(w => `<li><b>${w.number}.</b> ${w.question}</li>`)
        .join('');
        
      const verticalClues = grid.placedWords
        .filter(w => w.direction === 'vertical')
        .map(w => `<li><b>${w.number}.</b> ${w.question}</li>`)
        .join('');

      const htmlContent = `
        <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
        <head>
          <meta charset='utf-8'>
          <title>Krossvord ${withAnswers ? '(Javoblar bilan)' : ''}</title>
          <style>
            body { font-family: 'Arial', sans-serif; padding: 40px; }
            h1 { color: #4f46e5; font-size: 24pt; margin-bottom: 10pt; }
            .date { color: #64748b; font-size: 10pt; margin-bottom: 20pt; }
            h2 { color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 5pt; margin-top: 20pt; font-size: 16pt; }
            .grid-container { text-align: center; margin: 20pt 0; }
            ul { list-style-type: none; padding-left: 0; }
            li { margin-bottom: 6pt; font-size: 11pt; }
            b { color: #4f46e5; }
          </style>
        </head>
        <body>
          <h1>Krossvord ${withAnswers ? '(Javoblar bilan)' : ''}</h1>
          <p class="date">Sana: ${new Date().toLocaleDateString()}</p>
          
          <div class="grid-container">
            <img src="${imgData}" width="${canvas.width / 2}" />
          </div>
          
          <div class="clues-section">
            <h2>Gorizontal:</h2>
            <ul>${horizontalClues}</ul>
            
            <h2>Vertikal:</h2>
            <ul>${verticalClues}</ul>
          </div>
        </body>
        </html>
      `;

      const blob = new Blob(['\ufeff', htmlContent], {
        type: 'application/msword'
      });
      
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `krossvord_${withAnswers ? 'javoblar' : 'bosh'}.doc`;
      link.click();
      URL.revokeObjectURL(link.href);
      
    } catch (err) {
      console.error('Word Export error:', err);
      setError('Wordga eksport qilishda xatolik yuz berdi.');
    } finally {
      setShowAnswers(originalShowAnswers);
      setMode(originalMode);
      setIsExporting(false);
    }
  };

  const checkAnswers = () => {
    setShowAnswers(true);
    
    if (!grid) return;
    
    let allCorrect = true;
    let hasEmpty = false;
    
    grid.cells.forEach((row, y) => {
      row.forEach((cell, x) => {
        if (cell) {
          const userAnswer = userAnswers[`${x},${y}`] || '';
          const correctAnswer = language === 'latin' ? cell.char : convertToCyrillic(cell.char);
          if (userAnswer !== correctAnswer) {
            allCorrect = false;
          }
          if (!userAnswer) {
            hasEmpty = true;
          }
        }
      });
    });
    
    if (allCorrect && !hasEmpty) {
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#4f46e5', '#10b981', '#f59e0b', '#ef4444']
      });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans transition-colors duration-300">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <Grid className="text-white w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Krossvord <span className="text-indigo-600 dark:text-indigo-400">Generator</span></h1>
          </div>
          
          <div className="flex items-center gap-2">
            {!isStudentView && grid && (
              <button 
                onClick={saveToCloud}
                disabled={isCloudSaving}
                className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors flex items-center gap-2 text-sm font-bold disabled:opacity-50"
                title="Bulutga saqlash va ulashish"
              >
                {isCloudSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
                <span className="hidden sm:inline">Bulutga saqlash</span>
              </button>
            )}
            
            {cloudId && (
              <button 
                onClick={() => setShowShareModal(true)}
                className="p-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border border-amber-100 dark:border-amber-900/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors flex items-center gap-2 text-sm font-bold"
                title="Ulashish"
              >
                <Share2 className="w-4 h-4" />
                <span className="hidden sm:inline">Ulashish</span>
              </button>
            )}

            <button 
              onClick={() => setIsStudentView(!isStudentView)}
              className={cn(
                "p-2 rounded-lg transition-colors flex items-center gap-2 text-sm font-bold border",
                isStudentView 
                  ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30"
                  : "hover:bg-indigo-50 dark:hover:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border-indigo-100 dark:border-indigo-900/30"
              )}
              title={isStudentView ? "Admin rejimiga qaytish" : "O'quvchi ko'rinishiga o'tish"}
            >
              {isStudentView ? <Settings className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span className="hidden sm:inline">{isStudentView ? "Admin rejimi" : "O'quvchi rejimi"}</span>
            </button>
            
            <button 
              onClick={() => setLanguage(language === 'latin' ? 'cyrillic' : 'latin')}
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title={language === 'latin' ? 'Kirillchaga o\'tish' : 'Lotincha o\'tish'}
            >
              <Languages className="w-5 h-5" />
              <span className="sr-only">Tilni o'zgartirish</span>
            </button>
            <button 
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      <main className={cn("mx-auto p-4 md:p-8", isStudentView ? "max-w-5xl" : "max-w-7xl")}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Input or Clues */}
          {!isStudentView && (
            <div className="lg:col-span-4 space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="flex border-b border-slate-200 dark:border-slate-800">
                <button 
                  onClick={() => setMode('edit')}
                  className={cn(
                    "flex-1 py-3 text-sm font-medium transition-colors",
                    mode === 'edit' ? "bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border-b-2 border-indigo-600" : "hover:bg-slate-50 dark:hover:bg-slate-800"
                  )}
                >
                  <Settings className="w-4 h-4 inline-block mr-2" />
                  Tahrirlash
                </button>
                <button 
                  onClick={() => grid && setMode('preview')}
                  disabled={!grid}
                  className={cn(
                    "flex-1 py-3 text-sm font-medium transition-colors disabled:opacity-50",
                    mode === 'preview' ? "bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border-b-2 border-indigo-600" : "hover:bg-slate-50 dark:hover:bg-slate-800"
                  )}
                >
                  <Eye className="w-4 h-4 inline-block mr-2" />
                  Ko'rish
                </button>
                <button 
                  onClick={() => grid && setMode('solve')}
                  disabled={!grid}
                  className={cn(
                    "flex-1 py-3 text-sm font-medium transition-colors disabled:opacity-50",
                    mode === 'solve' ? "bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border-b-2 border-indigo-600" : "hover:bg-slate-50 dark:hover:bg-slate-800"
                  )}
                >
                  <Play className="w-4 h-4 inline-block mr-2" />
                  Yechish
                </button>
              </div>

              <div className="p-6">
                <AnimatePresence mode="wait">
                  {mode === 'edit' ? (
                    <motion.div 
                      key="edit"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <h2 className="font-semibold">Savol va Javoblar</h2>
                        <span className="text-xs text-slate-500">{items.length} ta so'z</span>
                      </div>
                      
                      <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
                        {items.map((item, index) => (
                          <div key={item.id} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2 group">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-400">#{index + 1}</span>
                              <button 
                                onClick={() => removeItem(item.id)}
                                className="text-slate-400 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                            <input 
                              type="text" 
                              placeholder="Savol..."
                              value={item.question}
                              onChange={(e) => updateItem(item.id, 'question', e.target.value)}
                              className="w-full bg-transparent border-b border-slate-300 dark:border-slate-600 focus:border-indigo-500 outline-none py-1 text-sm transition-colors"
                            />
                            <input 
                              type="text" 
                              placeholder="Javob..."
                              value={item.answer}
                              onChange={(e) => updateItem(item.id, 'answer', e.target.value)}
                              className="w-full bg-transparent border-b border-slate-300 dark:border-slate-600 focus:border-indigo-500 outline-none py-1 text-sm font-mono tracking-widest uppercase transition-colors"
                            />
                          </div>
                        ))}
                      </div>

                      <button 
                        onClick={addItem}
                        className="w-full py-2 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-slate-500 hover:border-indigo-500 hover:text-indigo-500 transition-all flex items-center justify-center gap-2 text-sm"
                      >
                        <Plus className="w-4 h-4" />
                        Yangi so'z qo'shish
                      </button>

                      {error && (
                        <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-xs rounded-lg border border-red-200 dark:border-red-800">
                          {error}
                        </div>
                      )}

                      <button 
                        onClick={handleGenerate}
                        className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-lg shadow-indigo-200 dark:shadow-none transition-all flex items-center justify-center gap-2"
                      >
                        <RefreshCw className="w-5 h-5" />
                        Generatsiya qilish
                      </button>
                    </motion.div>
                  ) : (
                    <motion.div 
                      key="clues"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-6"
                    >
                      <div>
                        <h3 className="text-indigo-600 dark:text-indigo-400 font-bold text-sm uppercase tracking-wider mb-3 flex items-center gap-2">
                          <span className="w-2 h-2 bg-indigo-600 rounded-full"></span>
                          Gorizontal
                        </h3>
                        <div className="space-y-3">
                          {grid?.placedWords.filter(w => w.direction === 'horizontal').map(w => (
                            <div key={w.id} className="flex gap-3 text-sm">
                              <span className="font-bold text-indigo-600 dark:text-indigo-400 min-w-[1.5rem]">{w.number}.</span>
                              <p className="text-slate-600 dark:text-slate-400">{w.question}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h3 className="text-emerald-600 dark:text-emerald-400 font-bold text-sm uppercase tracking-wider mb-3 flex items-center gap-2">
                          <span className="w-2 h-2 bg-emerald-600 rounded-full"></span>
                          Vertikal
                        </h3>
                        <div className="space-y-3">
                          {grid?.placedWords.filter(w => w.direction === 'vertical').map(w => (
                            <div key={w.id} className="flex gap-3 text-sm">
                              <span className="font-bold text-emerald-600 dark:text-emerald-400 min-w-[1.5rem]">{w.number}.</span>
                              <p className="text-slate-600 dark:text-slate-400">{w.question}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                      
                      {mode === 'solve' && (
                        <button 
                          onClick={checkAnswers}
                          className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-lg shadow-emerald-200 dark:shadow-none transition-all flex items-center justify-center gap-2"
                        >
                          <Check className="w-5 h-5" />
                          Tekshirish
                        </button>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
            
            {/* Export Options */}
            {grid && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
                <h2 className="font-semibold flex items-center gap-2">
                  <Download className="w-4 h-4 text-blue-600" />
                  Word formatida yuklab olish
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <button 
                    onClick={() => exportAsWord(false)}
                    disabled={isExporting}
                    className="flex flex-col items-center justify-center p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-all gap-2 disabled:opacity-50 disabled:cursor-not-allowed group"
                  >
                    <FileText className="w-8 h-8 text-blue-500 group-hover:scale-110 transition-transform" />
                    <span className="text-xs font-bold uppercase tracking-wider">Word (Bosh)</span>
                  </button>
                  <button 
                    onClick={() => exportAsWord(true)}
                    disabled={isExporting}
                    className="flex flex-col items-center justify-center p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-all gap-2 disabled:opacity-50 disabled:cursor-not-allowed group"
                  >
                    <FileText className="w-8 h-8 text-indigo-500 group-hover:scale-110 transition-transform" />
                    <span className="text-xs font-bold uppercase tracking-wider">Word (Javob)</span>
                  </button>
                </div>
              </div>
            )}
            </div>
          )}

          {/* Right Column: Grid Display */}
          <div className={cn("lg:col-span-8", isStudentView && "lg:col-span-12")}>
            {isStudentView && grid && (
              <div className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
                  <h3 className="text-sm font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <span className="w-2 h-2 bg-indigo-600 rounded-full"></span>
                    Gorizontal
                  </h3>
                  <div className="space-y-3">
                    {grid.placedWords.filter(w => w.direction === 'horizontal').map(w => (
                      <div key={w.id} className="flex gap-3 text-sm md:text-base">
                        <span className="font-bold text-indigo-600 dark:text-indigo-400 min-w-[1.5rem]">{w.number}.</span>
                        <p className="text-slate-600 dark:text-slate-400">{w.question}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
                  <h3 className="text-base md:text-lg font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <span className="w-2 h-2 bg-emerald-600 rounded-full"></span>
                    Vertikal
                  </h3>
                  <div className="space-y-3">
                    {grid.placedWords.filter(w => w.direction === 'vertical').map(w => (
                      <div key={w.id} className="flex gap-3 text-sm md:text-base">
                        <span className="font-bold text-emerald-600 dark:text-emerald-400 min-w-[1.5rem]">{w.number}.</span>
                        <p className="text-slate-600 dark:text-slate-400">{w.question}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            
            <div className={cn(
              "bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center relative overflow-hidden",
              isStudentView ? "p-4 md:p-6 min-h-[400px]" : "p-6 md:p-10 min-h-[600px]"
            )}>
              {/* Export Loading Overlay */}
              <AnimatePresence>
                {isExporting && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 z-50 bg-white/60 dark:bg-slate-900/60 backdrop-blur-sm flex flex-col items-center justify-center gap-4"
                  >
                    <RefreshCw className="w-10 h-10 text-indigo-600 animate-spin" />
                    <p className="font-semibold text-indigo-600">Eksport qilinmoqda...</p>
                  </motion.div>
                )}
              </AnimatePresence>
              {/* Background Decoration */}
              <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 rounded-full -mr-32 -mt-32 blur-3xl"></div>
              <div className="absolute bottom-0 left-0 w-64 h-64 bg-emerald-500/5 rounded-full -ml-32 -mb-32 blur-3xl"></div>

              {!grid ? (
                <div className="text-center space-y-4 max-w-md mx-auto">
                  <div className="w-20 h-20 bg-indigo-50 dark:bg-indigo-900/20 rounded-full flex items-center justify-center mx-auto mb-6">
                    <Grid className="w-10 h-10 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <h2 className="text-2xl font-bold">Krossvord tayyor emas</h2>
                  <p className="text-slate-500 dark:text-slate-400">
                    Chap tomondagi panelda savol va javoblarni kiriting, so'ngra "Generatsiya qilish" tugmasini bosing.
                  </p>
                </div>
              ) : (
                <div className="w-full flex flex-col items-center gap-8">
                  <div 
                    ref={gridRef}
                    className={cn(
                      "bg-white dark:bg-slate-900 rounded-lg shadow-inner",
                      isStudentView ? "p-4" : "p-4"
                    )}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(${grid.width}, minmax(0, 1fr))`,
                      gap: '2px',
                      width: 'fit-content',
                      maxWidth: '100%',
                    }}
                  >
                    {grid.cells.map((row, y) => (
                      row.map((cell, x) => (
                        <div 
                          key={`${x}-${y}`}
                          className={cn(
                            "relative aspect-square border transition-all duration-300 flex items-center justify-center font-bold",
                            isStudentView 
                              ? "w-10 h-10 md:w-12 md:h-12 text-lg md:text-xl" 
                              : "w-8 h-8 md:w-10 md:h-10 text-sm md:text-base",
                            cell 
                              ? "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600" 
                              : "bg-slate-100 dark:bg-slate-950 border-transparent"
                          )}
                        >
                          {cell && (
                            <>
                              {cell.number && (
                                <span className={cn(
                                  "absolute top-0.5 left-0.5 leading-none text-slate-400 select-none",
                                  isStudentView ? "text-[10px] md:text-[14px]" : "text-[8px] md:text-[10px]"
                                )}>
                                  {cell.number}
                                </span>
                              )}
                              
                              {mode === 'solve' ? (
                                <input 
                                  type="text"
                                  maxLength={1}
                                  value={userAnswers[`${x},${y}`] || ''}
                                  onChange={(e) => {
                                    const val = e.target.value.toUpperCase();
                                    setUserAnswers({ ...userAnswers, [`${x},${y}`]: val });
                                    // Auto-focus next cell? (Optional enhancement)
                                  }}
                                  className={cn(
                                    "w-full h-full bg-transparent text-center outline-none uppercase",
                                    showAnswers && userAnswers[`${x},${y}`] === (language === 'latin' ? cell.char : convertToCyrillic(cell.char))
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : showAnswers && userAnswers[`${x},${y}`] !== (language === 'latin' ? cell.char : convertToCyrillic(cell.char))
                                      ? "text-red-600 dark:text-red-400"
                                      : "text-slate-900 dark:text-slate-100"
                                  )}
                                />
                              ) : (
                                <span className={cn(
                                  "transition-opacity duration-300",
                                  showAnswers || mode === 'preview' ? "opacity-100" : "opacity-0"
                                )}>
                                  {language === 'latin' ? cell.char : convertToCyrillic(cell.char)}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      ))
                    ))}
                  </div>
                  
                  <div className="flex flex-wrap items-center justify-center gap-4">
                    {isStudentView && (
                      <button 
                        onClick={checkAnswers}
                        className="px-8 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full font-bold shadow-lg shadow-emerald-200 dark:shadow-none transition-all flex items-center justify-center gap-2 text-base"
                      >
                        <Check className="w-5 h-5" />
                        Natijani tekshirish
                      </button>
                    )}
                    <button 
                      onClick={() => setShowAnswers(!showAnswers)}
                      className="px-6 py-2 rounded-full border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-sm font-medium flex items-center gap-2"
                    >
                      {showAnswers ? <Eye className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      {showAnswers ? "Javoblarni yashirish" : "Javoblarni ko'rsatish"}
                    </button>
                    <button 
                      onClick={() => {
                        setGrid(null);
                        localStorage.removeItem('krossvord_grid');
                        setMode('edit');
                      }}
                      className="px-6 py-2 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors text-sm font-medium flex items-center gap-2"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Qaytadan boshlash
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
      
      {/* Footer */}
      <footer className="mt-12 border-t border-slate-200 dark:border-slate-800 py-8 px-4">
        <div className="max-w-7xl mx-auto text-center space-y-4">
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            &copy; 2026 Krossvord Generator. Barcha huquqlar himoyalangan.
          </p>
          <div className="flex justify-center gap-6">
            <a href="#" className="text-xs text-slate-400 hover:text-indigo-500 transition-colors">Foydalanish shartlari</a>
            <a href="#" className="text-xs text-slate-400 hover:text-indigo-500 transition-colors">Maxfiylik siyosati</a>
            <a href="#" className="text-xs text-slate-400 hover:text-indigo-500 transition-colors">Bog'lanish</a>
          </div>
        </div>
      </footer>

      {/* Share Modal */}
      <AnimatePresence>
        {showShareModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold flex items-center gap-2">
                  <Share2 className="text-indigo-600 w-6 h-6" />
                  Krossvordni ulashish
                </h2>
                <button 
                  onClick={() => setShowShareModal(false)}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
                >
                  <Plus className="w-6 h-6 rotate-45" />
                </button>
              </div>
              
              <p className="text-slate-600 dark:text-slate-400">
                Krossvord muvaffaqiyatli bulutga saqlandi! Quyidagi havolani o'quvchilarga yuborishingiz mumkin:
              </p>
              
              <div className="space-y-4">
                <div className="flex items-center gap-2 p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                  <Link className="w-4 h-4 text-slate-400 shrink-0" />
                  <input 
                    type="text" 
                    readOnly 
                    value={`${window.location.origin}${window.location.pathname}?id=${cloudId}`}
                    className="bg-transparent border-none outline-none text-sm w-full font-mono text-slate-600 dark:text-slate-300"
                  />
                  <button 
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}?id=${cloudId}`);
                      // You could add a toast here
                    }}
                    className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                    title="Nusxa olish"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
                
                <div className="flex gap-3">
                  <a 
                    href={`${window.location.origin}${window.location.pathname}?id=${cloudId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Ochish
                  </a>
                  <button 
                    onClick={() => setShowShareModal(false)}
                    className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl font-bold transition-all"
                  >
                    Yopish
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Loading Overlay for Cloud Load */}
      <AnimatePresence>
        {isLoadingFromCloud && (
          <div className="fixed inset-0 z-[200] bg-white dark:bg-slate-950 flex flex-col items-center justify-center gap-4">
            <RefreshCw className="w-12 h-12 text-indigo-600 animate-spin" />
            <h2 className="text-xl font-bold">Krossvord yuklanmoqda...</h2>
            <p className="text-slate-500">Iltimos, kuting</p>
          </div>
        )}
      </AnimatePresence>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 10px;
        }
        .dark .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #334155;
        }
      `}</style>
    </div>
  );
}
