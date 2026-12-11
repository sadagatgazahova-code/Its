import React, { useEffect, useState } from 'react';
import { Download, FileCode2, Smartphone } from 'lucide-react';
import type { AndroidProjectFile } from '../shared/types';
import { api } from '../utils/api';

export function AndroidProjectView() {
  const [files, setFiles] = useState<AndroidProjectFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [meta, setMeta] = useState<{ packageName: string; minSdk: number; targetSdk: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getAndroidFiles()
      .then((res) => {
        setFiles(res.files);
        setMeta({ packageName: res.packageName, minSdk: res.minSdk, targetSdk: res.targetSdk });
        if (res.files.length > 0) {
          const preferred =
            res.files.find((f) => f.path.endsWith('MainActivity.kt')) ?? res.files[0];
          setSelectedPath(preferred.path);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedFile = files.find((f) => f.path === selectedPath) ?? null;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#2589FF]/12 text-[#2589FF] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#141414] dark:text-[#F4F4F6]">
              Нативный Android-клиент + встроенный Rust-бэкенд
            </h2>
            <p className="mt-0.5 text-xs text-[#5A5D66] dark:text-[#9EA2AE]">
              {meta
                ? `${meta.packageName} · minSdk ${meta.minSdk} / targetSdk ${meta.targetSdk} · Ktor WS · Room · libitd_backend.so (Rust Server + Voice FX)`
                : 'Загрузка структуры проекта...'}
            </p>
          </div>
        </div>

        <a
          href="/api/android/download"
          download="itd-open-android.zip"
          className="min-h-[44px] px-4 rounded-xl bg-[#2589FF] hover:bg-[#1C77E8] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Скачать Android (.zip)</span>
        </a>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#18181B] border border-black/[0.06] dark:border-white/[0.08] overflow-hidden grid grid-cols-1 lg:grid-cols-[290px_1fr] min-h-[520px]">
        <div className="border-b lg:border-b-0 lg:border-r border-black/[0.06] dark:border-white/[0.08] p-3 space-y-1 max-h-[300px] lg:max-h-[620px] overflow-y-auto">
          {loading ? (
            <p className="p-3 text-xs text-[#7A7E89]">Загрузка файлов...</p>
          ) : (
            files.map((f) => {
              const baseName = f.path.split('/').pop() ?? f.path;
              const name = f.path === 'app/build.gradle.kts' ? 'app/build.gradle.kts' : baseName;
              const isSelected = f.path === selectedPath;
              return (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedPath(f.path)}
                  className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#2589FF]/12 text-[#2589FF] font-semibold'
                      : 'text-[#3D4047] dark:text-[#C5C8D1] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{name}</span>
                  </span>
                  <span className="font-mono text-[10px] opacity-70 shrink-0 tabular-nums">
                    {(f.size / 1024).toFixed(1)}K
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex flex-col min-w-0 bg-[#0F1115] text-[#E6EDF3]">
          <div className="px-4 py-2.5 border-b border-white/10 text-xs font-mono text-[#9EA2AE] truncate">
            {selectedFile ? `android/${selectedFile.path}` : 'Выберите файл'}
          </div>
          <pre className="flex-1 p-4 text-xs leading-relaxed font-mono overflow-auto max-h-[580px]">
            <code>{selectedFile?.content ?? ''}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
