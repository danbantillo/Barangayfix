npm run build
if ($LASTEXITCODE -ne 0) { Write-Host "Build failed, not deploying."; exit 1 }
Remove-Item -Recurse -Force .vercel\output -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force .vercel\output\static | Out-Null
Copy-Item -Recurse -Force dist\* .vercel\output\static\
Set-Content -Path .vercel\output\config.json -Value '{"version":3,"routes":[{"handle":"filesystem"},{"src":"/(.*)","dest":"/index.html"}]}' -Encoding ascii
vercel deploy --prebuilt --prod
