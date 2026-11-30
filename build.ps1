<#
.SYNOPSIS
  AIRI 简体中文汉化补丁 —— 一键构建。

.DESCRIPTION
  三步走：解包（可选，用于查看）/ 构建（合并词典 + 注入）/ 回包（生成新 app.asar）。
  本脚本只读原版 asar，产物写到 .\dist\，不碰你已安装的文件。

.PARAMETER Asar
  原版 app.asar 的完整路径。通常形如：
    C:\Program Files\AIRI\resources\app.asar

.PARAMETER Unpack
  只解包：把 asar 里需要的几个文件解到 .\work\unpacked\。

.PARAMETER Build
  只构建：合并 36 份词典 → 生成运行时脚本 → 注入 bundle 与 index.html → 替换主进程字面量。

.PARAMETER Pack
  只回包：用原版 asar + 替换后的文件生成 .\dist\app.asar。

.PARAMETER All
  依次执行 Unpack → Build → Pack。

.PARAMETER Out
  输出 asar 路径。默认 .\dist\app.asar

.PARAMETER AsarPrefix
  asar 内部路径前缀。AIRI 的 asar 里文件都在 out/bundle\ 下，默认 out/bundle/。若你的版本层级不同，改这个参数。

.PARAMETER SkipMainLiterals
  跳过主进程字面量替换（托盘菜单、原生对话框）。缺这一步托盘菜单仍是英文。

.PARAMETER Help
  显示本帮助。

.EXAMPLE
  pwsh -File build.ps1 -Asar "C:\Program Files\AIRI\resources\app.asar" -All

.EXAMPLE
  pwsh -File build.ps1 -Asar "C:\Program Files\AIRI\resources\app.asar" -Build
#>
[CmdletBinding()]
param(
  [string]$Asar = '',
  [switch]$Unpack,
  [switch]$Build,
  [switch]$Pack,
  [switch]$All,
  [string]$Out = '',
  [string]$AsarPrefix = 'out/bundle/',
  [switch]$SkipMainLiterals,
  [switch]$Help
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

$Root    = $PSScriptRoot
$Work    = Join-Path $Root 'work'
$Dist    = Join-Path $Root 'dist'
$DictDir = Join-Path $Root 'dicts'
$Template= Join-Path $Root 'patch\inject\zh-runtime-template.js'

# 产物在 asar 里的相对路径（随版本可能变化，可用 -BundleRel 覆盖）
$BundleRel = 'renderer/assets/main-CqiJ1MQx.js'
$HtmlRel   = 'renderer/index.html'
$MainRel   = 'main/index.mjs'

function Say($m) { Write-Host "[build] $m" }
function Die($m) { Write-Host "[build] 中止：$m" -ForegroundColor Red; exit 1 }

if ($Help -or (-not $Unpack -and -not $Build -and -not $Pack -and -not $All)) {
  Get-Help $PSCommandPath -Detailed
  exit 0
}

if ($All) { $Unpack = $true; $Build = $true; $Pack = $true }

if ([string]::IsNullOrWhiteSpace($Asar)) { Die '必须用 -Asar 指定原版 app.asar 路径（例如 "C:\Program Files\AIRI\resources\app.asar"）' }
if (-not (Test-Path -LiteralPath $Asar)) { Die "找不到 asar：$Asar" }
$Asar = (Resolve-Path -LiteralPath $Asar).Path

# ---- 前置检查 ----
Say '检查前置 ...'
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { Die '找不到 node。请安装 Node.js 18+ 并确保在 PATH 中。' }
$nodeVer = (& node -v).Trim()
Say "node = $nodeVer"

foreach ($t in @('asar-extract-one.js','asar-pack.js','dict-build.js','main-literal-replace.js')) {
  if (-not (Test-Path -LiteralPath (Join-Path $Root "tools\$t"))) { Die "缺少 tools\$t" }
}
if (-not (Test-Path -LiteralPath $Template)) { Die "缺少 patch\inject\zh-runtime-template.js" }
if (-not (Test-Path -LiteralPath $DictDir)) { Die "缺少 dicts\ 目录" }
$dictCount = (Get-ChildItem -LiteralPath $DictDir -File -Filter '*.json').Count
Say "词典文件 = $dictCount 份"
if ($dictCount -lt 1) { Die 'dicts\ 里没有 json 词典' }

New-Item -ItemType Directory -Force -Path $Work, $Dist, (Join-Path $Work 'unpacked') | Out-Null

$UnpackedRoot = Join-Path $Work 'unpacked'
$OutDir       = Join-Path $Work 'out'
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

function Extract-FromAsar($rel, $dest) {
  $full = Join-Path $UnpackedRoot $dest
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $full) | Out-Null
  & node (Join-Path $Root 'tools\asar-extract-one.js') $Asar $rel $full | Out-Null
  if ($LASTEXITCODE -ne 0) { Die "解包失败：$rel" }
  return $full
}

# ---- 1) 解包 ----
$bundleFile = $null; $htmlFile = $null; $mainFile = $null
if ($Unpack) {
  Say '解包需要的文件 ...'
  $bundleFile = Extract-FromAsar ($AsarPrefix + $BundleRel) "bundle\$BundleRel"
  $htmlFile   = Extract-FromAsar ($AsarPrefix + $HtmlRel)   "bundle\$HtmlRel"
  Say "  $BundleRel  -> $([math]::Round((Get-Item $bundleFile).Length/1MB,1)) MB"
  Say "  $HtmlRel    -> $htmlFile"
  if (-not $SkipMainLiterals) {
    $mainFile = Extract-FromAsar ($AsarPrefix + $MainRel) "bundle\$MainRel"
    Say "  $MainRel    -> $mainFile"
  }
}

# ---- 2) 构建 ----
$newBundle = $null; $newHtml = $null; $newMain = $null
$litOut = @{}
if ($Build) {
  Say '合并词典 -> 运行时脚本 ...'
  $scriptOut = Join-Path $OutDir 'zh-runtime.js'
  $conflicts = Join-Path $OutDir 'dict-conflicts.json'
  & node (Join-Path $Root 'tools\dict-build.js') --template $Template --dict-dir $DictDir --script-out $scriptOut --conflicts $conflicts
  if ($LASTEXITCODE -ne 0) { Die 'dict-build 失败' }
  if (-not (Test-Path -LiteralPath $scriptOut)) { Die "dict-build 没有产出 $scriptOut" }
  Say "  运行时脚本 = $([math]::Round((Get-Item $scriptOut).Length/1KB,1)) KB"

  if (-not $bundleFile) { $bundleFile = Join-Path $UnpackedRoot "bundle\$BundleRel" }
  if (-not $htmlFile)   { $htmlFile   = Join-Path $UnpackedRoot "bundle\$HtmlRel" }
  if (-not (Test-Path -LiteralPath $bundleFile)) { Die "找不到 $bundleFile，先跑 -Unpack" }
  if (-not (Test-Path -LiteralPath $htmlFile))   { Die "找不到 $htmlFile，先跑 -Unpack" }

  Say '注入 bundle ...'
  $newBundle = Join-Path $OutDir 'main-bundle.zh.js'
  & node (Join-Path $Root 'patch\inject-dict.js') --template $scriptOut --bundle $bundleFile --out $newBundle
  if ($LASTEXITCODE -ne 0) { Die '注入 bundle 失败' }

  Say '注入 index.html ...'
  $newHtml = Join-Path $OutDir 'index.zh.html'
  & node (Join-Path $Root 'patch\inject-dict.js') --template $scriptOut --html $htmlFile --out $newHtml
  if ($LASTEXITCODE -ne 0) { Die '注入 index.html 失败' }

  if (-not $SkipMainLiterals) {
    $manifest = Join-Path $Root 'patch\manifest-ui.json'
    if (Test-Path -LiteralPath $manifest) {
      if (-not $mainFile) { $mainFile = Join-Path $UnpackedRoot "bundle\$MainRel" }
      if (Test-Path -LiteralPath $mainFile) {
        Say '替换主进程字面量（托盘菜单、原生对话框）...'
        $rels = @(& node (Join-Path $Root 'patch\list-manifest-files.js') $manifest)
        if ($rels.Count -eq 0) { Say '  警告：manifest 里没有文件条目' }
        foreach ($oneRel in $rels) {
          $safe = ($oneRel -replace '[\\/:]', '_')
          $srcFile = Join-Path $UnpackedRoot "bundle\$oneRel"
          if (-not (Test-Path -LiteralPath $srcFile)) {
            $srcFile = Extract-FromAsar ($AsarPrefix + $oneRel) "bundle\$oneRel"
          }
          $dst = Join-Path $OutDir ("lit-" + $safe)
          & node (Join-Path $Root 'tools\main-literal-replace.js') --manifest $manifest --file $srcFile --file-key $oneRel --out $dst
          if ($LASTEXITCODE -ne 0) { Die "主进程字面量替换失败：$oneRel" }
          $script:litOut[$oneRel] = $dst
        }
      } else {
        Say '  跳过：未解包 main/index.mjs'
      }
    } else {
      Say '  跳过：没有 patch\manifest-ui.json'
    }
  }
}

# ---- 3) 回包 ----
if ($Pack) {
  if (-not $newBundle) { $newBundle = Join-Path $OutDir 'main-bundle.zh.js' }
  if (-not $newHtml)   { $newHtml   = Join-Path $OutDir 'index.zh.html' }
  if (-not $newMain)   { $newMain   = Join-Path $OutDir 'main-index.zh.mjs' }

  $replace = @{}
  if (Test-Path -LiteralPath $newBundle) { $replace[($AsarPrefix + $BundleRel)] = $newBundle }
  if (Test-Path -LiteralPath $newHtml)   { $replace[($AsarPrefix + $HtmlRel)]   = $newHtml }
  # 主进程字面量：-Build 与 -Pack 分开跑时 $litOut 为空，这里按 manifest 回查 work\out 里的产物
  if ($litOut.Count -eq 0) {
    $mlManifest = Join-Path $Root 'patch\manifest-ui.json'
    if (Test-Path -LiteralPath $mlManifest) {
      $rels2 = @(& node (Join-Path $Root 'patch\list-manifest-files.js') $mlManifest)
      foreach ($oneRel in $rels2) {
        $safe = ($oneRel -replace '[\\/:]', '_')
        $cand = Join-Path $OutDir ("lit-" + $safe)
        if (Test-Path -LiteralPath $cand) { $replace[($AsarPrefix + $oneRel)] = $cand }
      }
    }
  } else {
    foreach ($k in $litOut.Keys) { if (Test-Path -LiteralPath $litOut[$k]) { $replace[($AsarPrefix + $k)] = $litOut[$k] } }
  }

  if ($replace.Count -eq 0) { Die '没有可替换的产物，先跑 -Build' }

  if ([string]::IsNullOrWhiteSpace($Out)) { $Out = Join-Path $Dist 'app.asar' }
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Out) | Out-Null

  Say "回包 -> $Out"
  Say "  替换文件数 = $($replace.Count)"
  $mapJson = $replace.GetEnumerator() | ForEach-Object { $_.Key + '=' + $_.Value }
  $args = @('--asar', $Asar, '--out', $Out)
  foreach ($kv in $replace.GetEnumerator()) { $args += @('--replace', ($kv.Key + '=' + $kv.Value)) }
  & node (Join-Path $Root 'tools\asar-pack.js') @args
  if ($LASTEXITCODE -ne 0) { Die 'asar-pack 失败' }
  if (-not (Test-Path -LiteralPath $Out)) { Die "回包后找不到 $Out" }

  $size = [math]::Round((Get-Item -LiteralPath $Out).Length/1MB, 1)
  $sha  = (Get-FileHash -LiteralPath $Out -Algorithm SHA256).Hash
  Say ''
  Say '=== 完成 ==='
  Say "产物    : $Out"
  Say "大小    : $size MB"
  Say "sha256  : $sha"
  Say ''
  Say '安装：先备份 <AIRI 安装目录>\resources\app.asar，再把上面的产物覆盖过去。'
  Say '回滚：pwsh -File patch\rollback.ps1'
}