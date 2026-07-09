@echo off
title Llama Server (Qwen 3.6 35B Uncensored)
echo ==========================================================
echo Iniciando llama-server.exe con Qwen 3.6 35B Uncensored...
echo ==========================================================
cd /d D:\beellama
llama-server.exe --model .\models\Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf --alias Qwen3.6-35B-A3B-Q4_K_M --split-mode layer -ngl all -t 16 -tb 32 --prio 2 --no-mmap --mlock --flash-attn on --tensor-split 1,1 -b 1024 --host 0.0.0.0 --port 8100 --parallel 4 -c 262144 -kvu --temp 0.60 --top-k 20 --top-p 0.95 --min-p 0.05 --presence-penalty 0.0 --repeat-penalty 1.0 --cache-type-k turbo3_tcq --cache-type-v turbo3_tcq -n 40000
pause
