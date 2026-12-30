& {
  $map = @{}
  $sh = New-Object -ComObject Shell.Application
  Get-ChildItem -Recurse -File | Where-Object { $_.Extension -match '\.(wav|mp3|ogg|m4a|flac|aac)$' } | ForEach-Object {
    $f = $sh.Namespace($_.DirectoryName)
    $i = $f.ParseName($_.Name)
    $d = $f.GetDetailsOf($i, 27)
    if ($d -match '(\d+):(\d+):(\d+)') {
      $sec = [int]$matches[1]*3600 + [int]$matches[2]*60 + [int]$matches[3]
      if ($sec -gt 0) { $map[(Resolve-Path -LiteralPath $_.FullName -Relative).TrimStart('.','\','/').Replace('\','/')] = $sec }
    }
  }
  $map | ConvertTo-Json | Set-Content -LiteralPath 'sfx_index.json' -Encoding UTF8
  Write-Host ('Wrote sfx_index.json (' + $map.Count + ' files)') -ForegroundColor Green
}