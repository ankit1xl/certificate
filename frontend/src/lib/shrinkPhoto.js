const LONGEST = 2200;
/** A phone photo of a paper is often 5 to 10 MB. This keeps it readable and small; anything else is returned as it is. */
export async function shrinkPhoto(file) {
  if (!/^image\/(png|jpeg)$/.test(file.type) || file.size < 900_000) return file;
  try {
    const picture = await createImageBitmap(file);
    const scale = Math.min(1, LONGEST / Math.max(picture.width, picture.height));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff'; // clear parts of a PNG would turn black
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    const small = await new Promise((done) => { canvas.toBlob(done, 'image/jpeg', 0.85); });
    return small && small.size < file.size ? new File([small], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }) : file;
  } catch { return file; } // the server decides about a picture the browser cannot read
}
