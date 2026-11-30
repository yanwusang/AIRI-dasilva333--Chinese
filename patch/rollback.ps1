<#
.SYNOPSIS
  回滚：把备份的原版 app.asar 还原回去。

.DESCRIPTION
  不指定 -BackupFile 时，自动选 _zh-backup 目录里最新的一份备份。
  还原前会校验备份文件存在且可读，还原后复验 sha256。

.PARAMETER TargetRoot
  AIRI 安装根目录（含 resources\）。

.PARAMETER BackupFile
  指定要还原的备份文件。省略则自动选最新一份。

.EXAMPLE
  pwsh -File patch\rollback.ps1 -TargetRoot "C:\Program Files\AIRI"

.EXAMPLE
  pwsh -File patch\rollback.ps1 -TargetRoot "C:\Program Files\AIRI" -BackupFile "C:\Program Files\AIRI\resources\_zh-backup\app.asar.orig.20261130-120000"
#>
[CmdletBinding()]
param(
  [string]$TargetRoot = '',
  [string]$BackupFile = ''
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

function Say($m) { Write-Host "[rollback] $m" }
function Die($m) { Write-Host "[rollback] 中止：$m" -ForegroundColor Red; exit 1 }

if ([string]::IsNullOrWhiteSpace($TargetRoot)) {
  Die '必须用 -TargetRoot 指定 AIRI 安装目录（例如 "C:\Program Files\AIRI"）'
}

$target = Join-Path $TargetRoot 'resources\app.asar'
$backupDir = Join-Path $TargetRoot 'resources\_zh-backup'

if ([string]::IsNullOrWhiteSpace($BackupFile)) {
  if (-not (Test-Path -LiteralPath $backupDir)) { Die "找不到备份目录：$backupDir" }
  $cands = Get-ChildItem -LiteralPath $backupDir -File -Filter 'app.asar.orig.*' |
    Sort-Object LastWriteTime -Descending
  if (-not $cands) { Die "$backupDir 里没有备份" }
  $BackupFile = $cands[0].FullName
  Say "未指定 -BackupFile，自动选用最新备份：$($cands[0].Name)"
}

if (-not (Test-Path -LiteralPath $BackupFile)) { Die "找不到备份文件：$BackupFile" }
$bakSha = (Get-FileHash -LiteralPath $BackupFile -Algorithm SHA256).Hash
Say "备份 sha256 = $bakSha"

if (Test-Path -LiteralPath $target) {
  $curSha = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
  Say "当前 sha256 = $curSha"
}

Say '还原 ...'
Copy-Item -LiteralPath $BackupFile -Destination $target -Force
$after = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
if ($after -ne $bakSha) { Die "还原后 sha256 不匹配（$after != $bakSha）" }

Say ''
Say "完成。app.asar 已还原为：$after"
Say '启动 AIRI 确认界面恢复英文。'