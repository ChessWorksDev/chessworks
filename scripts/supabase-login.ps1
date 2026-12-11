# Logs the Supabase CLI in with an access token, then links this folder to your project.
# The token is typed at a hidden prompt, so it isn't shown on screen or saved in shell history.
# Get a token at https://supabase.com/dashboard/account/tokens (it starts with sbp_).

$secure = Read-Host 'Paste your Supabase access token (starts with sbp_), then press Enter' -AsSecureString
$token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)).Trim()

if (-not $token.StartsWith('sbp_')) {
    Write-Host 'That is not an access token. Tokens start with sbp_ (it is not your password).' -ForegroundColor Red
    exit 1
}

npx supabase login --token $token --name chessworks-cli
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ''
Write-Host 'Logged in. Now pick your project, then type your DATABASE password (set when you created the project).' -ForegroundColor Green
npx supabase link
