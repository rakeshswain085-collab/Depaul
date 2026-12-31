using System.ComponentModel;
using System.Windows;

namespace DePaulTallyConnector.App;

public partial class MainWindow : Window
{
    public bool AllowExit { get; set; }

    public MainWindow()
    {
        InitializeComponent();
    }

    protected override void OnClosing(CancelEventArgs e)
    {
        if (!AllowExit)
        {
            // Minimize to system tray instead of killing active background synchronization
            e.Cancel = true;
            Hide();
            return;
        }
        base.OnClosing(e);
    }
}
