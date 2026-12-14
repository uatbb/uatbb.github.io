# ============================================================
#  استعادة البيانات من نسخة احتياطية (tenders.json + downloads.json)
#  --------------------------------------------------------------
#  الاستخدام:
#    .\restore.ps1 -ServiceKey "مفتاح_service_role" -Tenders ".\tenders.json" -Downloads ".\downloads.json"
#
#  - يحذف البيانات الحالية ثم يحمّل النسخة (استبدال كامل)
#  - أضف -KeepData إذا أردت الإبقاء على البيانات الحالية (إضافة بدل استبدال)
#  - حسابات الموظفين (users.json) لا تُستعاد آليًا:
#    أنشئها من تبويب "الحسابات" في اللوحة (كلمات المرور لا تُنسخ أبدًا)
#  - ملفات PDF: انسخها من R2 (backups/files/...) وأعد رفعها عند الحاجة
# ============================================================
param(
  [Parameter(Mandatory = $true)][string]$ServiceKey,
  [Parameter(Mandatory = $true)][string]$Tenders,
  [Parameter(Mandatory = $true)][string]$Downloads,
  [switch]$KeepData
)

$ErrorActionPreference = 'Stop'
$base = "https://oxlrqapdxlivjzgrupxd.supabase.co"
$H = @{ apikey = $ServiceKey; Authorization = "Bearer $ServiceKey"; "Content-Type" = "application/json" }

function ReadJsonArray([string]$path) {
  $raw = Get-Content $path -Raw | ConvertFrom-Json
  if ($raw -isnot [System.Array]) { $raw = @($raw) }
  return ,@($raw)
}

$t = ReadJsonArray $Tenders
$d = ReadJsonArray $Downloads
Write-Output ("rows to restore: tenders=" + $t.Count + " downloads=" + $d.Count)

if (-not $KeepData) {
  Write-Output "clearing current data..."
  Invoke-RestMethod -Method DELETE -Uri "$base/rest/v1/tenders"   -Headers $H | Out-Null
  Invoke-RestMethod -Method DELETE -Uri "$base/rest/v1/downloads" -Headers $H | Out-Null
}

if ($t.Count -gt 0) {
  Invoke-RestMethod -Method POST -Uri "$base/rest/v1/tenders" -Headers $H -Body ($t | ConvertTo-Json -Depth 8) | Out-Null
  Write-Output "tenders restored: $($t.Count)"
}
if ($d.Count -gt 0) {
  Invoke-RestMethod -Method POST -Uri "$base/rest/v1/downloads" -Headers $H -Body ($d | ConvertTo-Json -Depth 8) | Out-Null
  Write-Output "downloads restored: $($d.Count)"
}
Write-Output "DONE — افتح اللوحة وتأكد من البيانات"
