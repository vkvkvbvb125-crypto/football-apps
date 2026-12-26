# 장면 PNG 를 50fps H.264 MP4 로 묶는다. Windows 에 들어 있는 미디어 기능만 쓴다: powershell -File mp4.ps1 <PNG 폴더> <출력 절대 경로> <폭> <높이>
param($dir,$out,$w,$h)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Media.Editing.MediaComposition,Windows.Media.Editing,ContentType=WindowsRuntime];$null=[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime];$null=[Windows.Media.MediaProperties.MediaEncodingProfile,Windows.Media.MediaProperties,ContentType=WindowsRuntime];$null=[Windows.Media.Transcoding.TranscodeFailureReason,Windows.Media.Transcoding,ContentType=WindowsRuntime]
$m=[System.WindowsRuntimeSystemExtensions].GetMethods()
$op=($m|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0]
$opp=($m|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperationWithProgress`2'})[0]
function Wait-Op($o,$t){$k=$op.MakeGenericMethod($t).Invoke($null,@($o));$k.Wait();$k.Result}
$c=New-Object Windows.Media.Editing.MediaComposition;$add=[System.Collections.Generic.ICollection[Windows.Media.Editing.MediaClip]].GetMethod("Add")
foreach($f in Get-ChildItem $dir -Filter *.png|sort Name){$s=Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($f.FullName)) ([Windows.Storage.StorageFile]);$clip=Wait-Op ([Windows.Media.Editing.MediaClip]::CreateFromImageFileAsync($s,[TimeSpan]::FromMilliseconds(20))) ([Windows.Media.Editing.MediaClip]);$add.Invoke($c.Clips,@($clip))|Out-Null}
$p=[Windows.Media.MediaProperties.MediaEncodingProfile]::CreateMp4([Windows.Media.MediaProperties.VideoEncodingQuality]::HD1080p)
$p.Audio=$null;$p.Video.Width=$w;$p.Video.Height=$h;$p.Video.Bitrate=8000000;$p.Video.FrameRate.Numerator=50;$p.Video.FrameRate.Denominator=1
$d=Wait-Op ([Windows.Storage.StorageFolder,Windows.Storage,ContentType=WindowsRuntime]::GetFolderFromPathAsync((Split-Path $out))) ([Windows.Storage.StorageFolder])
$o=Wait-Op ($d.CreateFileAsync((Split-Path $out -Leaf),[Windows.Storage.CreationCollisionOption,Windows.Storage,ContentType=WindowsRuntime]::ReplaceExisting)) ([Windows.Storage.StorageFile])
$k=$opp.MakeGenericMethod([Windows.Media.Transcoding.TranscodeFailureReason],[double]).Invoke($null,@($c.RenderToFileAsync($o,[Windows.Media.Editing.MediaTrimmingPreference]::Precise,$p)));$k.Wait();"$($k.Result)"
