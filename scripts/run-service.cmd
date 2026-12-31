@echo off
cd /d D:\AutomationAgent
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0ensure-running.ps1"
