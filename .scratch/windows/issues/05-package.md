# 05 安装与桌面验收

Type: task
Status: ready-for-agent
Progress: done
Blocked by: 02, 03, 04

## 问题与目标

安装与桌面验收，见 [Windows 规格](../spec.md)。

## 范围

生成本地 x64 安装包及操作说明。

## 验收条件

从安装路径使用 --qa 冷启动，检查真实中文候选词、托盘、无开发服务器运行与重启读回。记录签名、硬件限制和未覆盖项。

## 验证证据

MSI 安装退出码 0，已复验安装路径、系统候选词和重启恢复。仅本地未签名包。详见[本机记录](../../../docs/verification/2026-12-16-windows.md)。

## Comments
