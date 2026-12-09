@echo off
rem Chamado pelo Chrome. Usa "python" ou, se nao houver, o lancador "py".
python -u "%~dp0ollama_host.py" %* 2>nul || py -3 -u "%~dp0ollama_host.py" %*
