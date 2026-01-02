# Script para completar rebase e fazer push
# Configura o editor do git para não abrir o vim
$env:GIT_EDITOR = "true"
git config core.editor true

# Remove arquivo swap do vim se existir
$swapFile = ".git\.COMMIT_EDITMSG.swp"
if (Test-Path $swapFile) {
    Write-Host "Removendo arquivo swap do vim..."
    Remove-Item -Path $swapFile -Force -ErrorAction SilentlyContinue
}

# Verifica se há rebase em andamento
if (Test-Path ".git\rebase-merge") {
    Write-Host "Há um rebase em andamento. Abortando para fazer commit normal..."
    git rebase --abort
}

# Adiciona todas as mudanças
Write-Host "`nAdicionando mudanças..."
git add .

# Verifica status
Write-Host "`nStatus do Git:"
git status --short

# Faz commit se houver mudanças
$status = git status --porcelain
if ($status) {
    Write-Host "`nFazendo commit das mudanças..."
    git commit -m "fix: ajustes finais sitemap e ResourcePreloader"
}

# Faz pull para integrar mudanças remotas do main
Write-Host "`nFazendo pull do main para integrar mudanças remotas..."
git fetch origin main
git pull origin main --rebase

# Faz push do branch fixSeo
Write-Host "`nFazendo push do branch fixSeo..."
git push --set-upstream origin fixSeo

Write-Host "`nConcluído!"

