# Eight programs: can a covered number be read back?

Can a number that a screenshot program hid with its own blur or mosaic be read back?

This folder measures it with the programs' own released code, at the settings each program starts with. Nothing in it touches a real screenshot: it draws random 16-digit numbers, lets each program hide them, and works out the digits from the covered picture alone.

You can also [try it in the browser](https://snapapp.im/tools/blur-test) with a number of your own. That page does the same arithmetic without the programs.

## Results

![A made-up card number, what eight programs' covers leave on the screen, and the digits that were read back from each](result.png)

The picture shows the first of the 30 numbers in large letters.

The table: the numbers of seed 20261226, read on December 25, 2026. A cell says how many of 30 whole numbers came back, and how many of the digits were right. A guess gets 10% of the digits.

| Program and cover | Letters of 32 pixels | Letters of 16 pixels |
| --- | --- | --- |
| ShareX, Blur | 7 of 30 (72%) | 0 of 30 (17%) |
| ShareX, Pixelate | 1 of 30 (58%) | 0 of 30 (41%) |
| Greenshot, Pixelize | 30 of 30 (100%) | 30 of 30 (100%) |
| Greenshot, Blur | 30 of 30 (100%) | 30 of 30 (100%) |
| ksnip, Blur | 30 of 30 (100%) | 30 of 30 (100%) |
| ksnip, Pixelate | 25 of 30 (96%) | 0 of 30 (23%) |
| Spectacle, Blur | 30 of 30 (100%) | 30 of 30 (100%) |
| Spectacle, Pixelate | 30 of 30 (100%) | 30 of 30 (100%) |
| Swappy, Blur | 30 of 30 (100%) | 30 of 30 (100%) |
| macshot, Pixelate | 3 of 30 (80%) | not tested |
| macshot, Blur | 30 of 30 (100%) | not tested |
| SnapApp for Mac, Blur | 30 of 30 (100%) | 0 of 30 (38%) |
| SnapApp for Mac, Pixelate | 3 of 30 (71%) | 0 of 30 (48%) |
| Flameshot, Pixelate | 0 of 30 (11%) | 0 of 30 (12%) |

Versions: ShareX 22.5.0 (blur 30, pixelate 20), Greenshot 1.3.328 (pixelize 5, blur 3), ksnip's kImageAnnotator 0.7.2 (10), Spectacle's KQuickImageEditor 0.7.0.1 (0.25), Flameshot 15.0.0, Swappy 1.8.0, macshot 4.4.0, SnapApp for Mac 0.3.45 (16). Every program was left at the settings it is installed with.

A number on the edge can come out differently on another computer: for SnapApp's Pixelate, [GitHub's Mac](https://github.com/founden-bot/snapapp-annotate/actions/runs/51789322509) read 2 of 30 large numbers and ours 3. All other rows came out the same there.

What this means for somebody who has to hide text, program by program: [Does blurring text in a screenshot hide it?](https://snapapp.im/blog/screenshot-tools-blur-tested) In one line: use a solid box.

The log has one more row, `flameshot_old`: Flameshot 15 with its setting "Insecure Pixelate" switched on. All 60 numbers came back from it.

## What the test does

1. `pictures.py` draws 30 random 16-digit numbers in letters of 16 pixels, and another 30 in letters of 32 pixels: ordinary text on an ordinary screen, and on a screen of twice the sharpness. Around each it takes an area a few pixels larger, the way a person drags one.
2. Each program hides that area with its own code. `real/windows` downloads the released ShareX and Greenshot and calls the classes that draw their covers. `real/linux` compiles the released source of ksnip, Spectacle, Flameshot and Swappy. `real/mac` does the same for macshot, and draws SnapApp's covers.
3. `check.py` compares our description of each cover (`covers.py`) with what the program really drew. On average they are less than one shade of 256 apart.
4. `read_back.py` gets the covered picture and nothing else, and looks for the 16 digits that would have left exactly these greys.
5. Only then does the workflow download the real numbers and `score.py` counts what was right.

The whole test runs in this repository's [Actions](https://github.com/founden-bot/snapapp-annotate/actions/workflows/eight-programs.yml). Give it another seed and it draws other numbers. The covered pictures of a run are kept with it for 90 days. What was read on December 25, 2026, and the answers, are in [results/](results).

## What the reader is told

- The letters and their size. In a real screenshot the text around the cover shows both.
- Which program made the cover, and that nobody changed its settings.
- Where the text starts, to within 3 pixels each way.
- That the text is 16 digits on a plain background, and that the picture was saved without loss (PNG).

Somebody who knows less has to try more. Somebody who knows none of it can still try the common programs one after the other.

## What it does not say

It says nothing about faces or number plates, about JPEG pictures, about letters instead of digits, or about programs whose code is not public. A low score means that *this* reader failed. It is no promise that a better one does.

## Run it yourself

```
python3 pictures.py test 1 && mv test/answers.json .
bash real/linux/run.sh test      # or real/mac/run.sh test, or ./real/windows/run.ps1 test
bash read.sh test
mv answers.json test/ && python3 score.py test
```

You need Python 3 with numpy and pillow; Qt 6, cairo, highway and a C++23 compiler for the Linux programs; .NET for the Windows ones; Xcode's command line tools for the Mac ones.

## Who made this

[SnapApp](https://snapapp.im), a maker of screenshot programs, so read it with that in mind: SnapApp's own Blur and Pixelate are in the table too. If we got one of these programs wrong, open an issue and we will correct it.

The code in this folder is under the MIT License. It contains no code of the programs it tests: it downloads that from their own pages, under their own licenses. The font is Liberation Sans (SIL Open Font License, see LiberationSans-LICENSE.txt).
