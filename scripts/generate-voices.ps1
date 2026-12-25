# Generate the bundled score announcements using installed Windows desktop voices.
Add-Type -AssemblyName System.Speech
$root=Join-Path $PSScriptRoot '../public/audio/voice'
$voices=@{it='Microsoft Elsa Desktop';en='Microsoft Zira Desktop'}
$format=New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000,[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,[System.Speech.AudioFormat.AudioChannel]::Mono)
foreach($language in @('it','en')){
 $directory=Join-Path $root $language
 New-Item -ItemType Directory -Force $directory | Out-Null
 $speaker=New-Object System.Speech.Synthesis.SpeechSynthesizer
 $speaker.SelectVoice($voices[$language])
 $speaker.Rate=0
 $speaker.Volume=100
 try{
  for($score=0;$score -le 60;$score++){
   $phrase=if($language -eq 'it'){"$score punti."}else{"$score points."}
   $path=Join-Path $directory "$score.wav"
   $speaker.SetOutputToWaveFile([IO.Path]::GetFullPath($path),$format)
   $speaker.Speak($phrase)
   $speaker.SetOutputToNull()
  }
  $events=if($language -eq 'it'){@{'180'='Centottanta!';win='Vittoria!';bust='Fuori punteggio.'}}else{@{'180'='One hundred and eighty!';win='Game shot!';bust='No score!'}}
  foreach($event in $events.Keys){
   $speaker.SetOutputToWaveFile([IO.Path]::GetFullPath((Join-Path $directory "$event.wav")),$format)
   $speaker.Speak($events[$event])
   $speaker.SetOutputToNull()
  }
 }finally{$speaker.Dispose()}
}
