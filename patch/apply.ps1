<#
.SYNOPSIS
  把构建出的汉化 asar 安装到 AIRI（覆盖 resources\app.asar），装前自动备份。

.DESCRIPTION
  流程：校验目标目录 -> 备份原 app.asar（带时间戳）-> 复制新 asar -> 复验 sha256。
  任何一步不符就中止，不动目标文件。校验失败可用 patch\rollback.ps1 还原。

.PARAMETER ZhAsar
  汉化版 asar 路径。默认 .\dist\app.asar

.PARAMETER TargetRoot
  AIRI 安装根目录（含 resources\）。例如 C:\Program Files\AIRI

.PARAMETER Force
  跳过 sha256 白名单校验。仅在你确认目标 asar 是自己改过的版本时使用。

.EXAMPLE
  pwsh -File patch\apply.ps1 -TargetRoot "C:\Program Files\AIRI"
#>
[CmdletBinding()]
param(
  [string]$ZhAsar = '',
  [string]$TargetRoot = '',
  [switch]$Force
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

$Root = Split-Path -Parent (Split-Path -Parent $PSCommandPath)
if ([string]::IsNullOrWhiteSpace($ZhAsar)) { $ZhAsar = Join-Path $Root 'dist\app.asar' }

# 上游发布的原版 app.asar（本补丁适配的基线）
$ORIG_SHA = 'C2618E5F66AF9E560696363290E355B04AAC51B3B4DFC2FF4715D13D90D9E8E3'

function Say($m) { Write-Host "[apply] $m" }
function Die($m) { Write-Host "[apply] 中止：$m" -ForegroundColor Red; exit 1 }

if ([string]::IsNullOrWhiteSpace($TargetRoot)) {
  Die '必须用 -TargetRoot 指定 AIRI 安装目录（例如 "C:\Program Files\AIRI"）'
}

$target = Join-Path $TargetRoot 'resources\app.asar'
$unpackedDir = Join-Path $TargetRoot 'resources\app.asar.unpacked'
$backupDir = Join-Path $TargetRoot 'resources\_zh-backup'

if (-not (Test-Path -LiteralPath $target)) { Die "找不到目标 asar：$target" }
if (-not (Test-Path -LiteralPath $ZhAsar)) { Die "找不到汉化 asar：$ZhAsar（先跑 build.ps1）" }
if (-not (Test-Path -LiteralPath $unpackedDir)) {
  Say "警告：$unpackedDir 不存在。AIRI 依赖 app.asar.unpacked 里的原生模块，缺了会起不来。"
}

Say "目标 asar : $target"
Say "汉化 asar : $ZhAsar"

$cur = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
Say "当前 sha256 = $cur"
if ($cur -eq $ORIG_SHA) {
  Say '校验通过：目标就是原始版本'
} elseif ($Force) {
  Say '警告：当前 sha256 不是已知原版，-Force 已指定，继续覆盖'
} else {
  Die '目标 asar 不是已知原版。可能是不同程序版本，或已被别的补丁改过。确认无误后加 -Force。'
}

$zhSha = (Get-FileHash -LiteralPath $ZhAsar -Algorithm SHA256).Hash
$zhSize = (Get-Item -LiteralPath $ZhAsar).Length
Say "汉化 sha256 = $zhSha（$zhSize 字节）"

if (-not (Test-Path -LiteralPath $backupDir)) { New-Item -ItemType Directory -Path $backupDir | Out-Null }
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = Join-Path $backupDir ('app.asar.orig.' + $stamp)
Say "备份 -> $backup"
Copy-Item -LiteralPath $target -Destination $backup -Force
$bSha = (Get-FileHash -LiteralPath $backup -Algorithm SHA256).Hash
if ($bSha -ne $cur) { Die "备份校验失败（$bSha != $cur）。目标文件未改动。" }
Say "备份校验通过：$bSha"

Say '覆盖目标 asar ...'
Copy-Item -LiteralPath $ZhAsar -Destination $target -Force
$newSha = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
if ($newSha -ne $zhSha) { Die "覆盖后 sha256 不匹配（$newSha != $zhSha）。用 rollback.ps1 还原，备份在 $backup" }

Say ''
Say "完成。目标 asar 现在是汉化版：$newSha"
Say "备份位置：$backup"
Say "回滚命令：pwsh -File patch\rollback.ps1 -BackupFile `"$backup`""
Say '下一步：启动 AIRI，检查设置页 / 托盘菜单 / 提供方列表是否显示中文。'